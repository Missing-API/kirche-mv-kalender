import { waitUntil } from "@vercel/functions";
import type { NextApiRequest, NextApiResponse } from "next";
import { Categories, ICategory } from "../../src/categories";
import { TIcsEvent, TIcsEventWrite } from "../../src/event";
import { getExport } from "../../src/kircheMvClient/getExport";
import { parseExport } from "../../src/kircheMvClient/parseExport";
import {
  readDetails,
  refreshDetails,
} from "../../src/kircheMvClient/fetchEventDetails/refreshDetails";
import { mapKircheMvEventToIcsEvent } from "../../src/mapKircheMvEventToIcsEvent";
import { VTIMEZONE } from "../../src/constants";
const ics = require("ics");

/**
 * @swagger
 * /api/{category}.ics:
 *   get:
 *     summary: Gets an event feed as ics for the given category.
 *     description: Fetches data from kirche-mv.de and returns an optimised event feed as ics.
 *     tags:
 *       - Events
 *     produces:
 *       - text/calendar
 *     parameters:
 *       - name: category
 *         description: >
 *            Event category as one of the following values
 *            * alle
 *            * bildung-kultur
 *            * ehrenamt
 *            * gemeindeleben
 *            * gottesdienste
 *            * konzerte-musik
 *            * sitzungen-gremien
 *            * sonstige
 *         in: path
 *         required: true
 *         type: string
 *         enum:
 *            - alle
 *            - bildung-kultur
 *            - ehrenamt
 *            - gemeindeleben
 *            - gottesdienste
 *            - konzerte-musik
 *            - sitzungen-gremien
 *            - sonstige
 *         default: "alle"
 *     responses:
 *       200:
 *         description: ICS event feed.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<any>
) {
  // check for incoming parameter
  const { category } = req.query;
  if (category.includes(".ics") === false) {
    res.status(400).json({
      status: 400,
      message: "Bad request. Please use a proper category ics filename.",
    });
    return;
  }

  // check for valid slug
  const categorySlug: string = (category as string).split(".")[0];
  if (Categories.filter((c) => c.slug === categorySlug).length !== 1) {
    res.status(404).json({
      status: 404,
      message: "Given category ics filename does not exist.",
    });
    return;
  }

  console.debug(`incoming category slug: ${categorySlug}`);

  const currentCategory: ICategory = Categories.filter(
    (c) => c.slug === categorySlug
  )[0];

  if (!currentCategory) {
    console.warn(`no category found for slug: ${categorySlug}`);
  } else {
    console.debug(`use external category id: ${currentCategory.externalId}`);
  }

  // At most two requests per category and day, see getExport. Never answer with
  // an empty calendar on failure, subscribers would drop all their events.
  let events: TIcsEvent[];
  try {
    events = parseExport(await getExport(currentCategory.externalId));
    if (events.length === 0) throw new Error("no events");
  } catch (error) {
    const message = `kirche-mv.de not available: ${(error as Error).message}`;
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ status: 502, message });
    return;
  }

  // Detail pages (images, attachments) cost one request per event. They stay
  // off unless the operator of kirche-mv.de agreed. New details are loaded
  // after the response and show up in the next feed call.
  if (process.env.FETCH_EVENT_DETAILS === "true") {
    const known = await readDetails(events);
    events.forEach((event) => {
      const details = known.get(event.uid)?.value;
      event.detailedDescription = details?.description;
      event.imageUrl = details?.imageUrl;
      event.attachmentUrl = details?.attachmentUrl;
    });
    waitUntil(refreshDetails(events, known));
  }

  const mappedEvents: TIcsEventWrite[] = events.map((event: TIcsEvent) => {
    return mapKircheMvEventToIcsEvent(event, currentCategory);
  });

  // create ics format
  let icsBody: string = ics.createEvents(mappedEvents).value;

  // add timezone to calendar feed
  icsBody = icsBody.replace("METHOD:PUBLISH", "METHOD:PUBLISH\n" + VTIMEZONE);

  res.setHeader("Content-Type", "application/calendar; charset=utf8");

  // add cache header to allow cdn caching of responses
  const cacheMaxAge: string = process.env.CACHE_MAX_AGE || "86400"; // 1 day
  const cacheStaleWhileRevalidate: string =
    process.env.CACHE_STALE_WHILE_REVALIDATE || "600"; // 10 minutes
  res.setHeader(
    "Cache-Control",
    `max-age=${cacheMaxAge}, s-maxage=${cacheMaxAge}, stale-while-revalidate=${cacheStaleWhileRevalidate}`
  );
  res.setHeader(
    "CDN-Cache-Control",
    `s-maxage=${cacheMaxAge}, stale-while-revalidate=${cacheStaleWhileRevalidate}`
  );

  res.status(200).send(icsBody);
}
