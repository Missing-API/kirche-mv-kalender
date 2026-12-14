import type { NextApiRequest, NextApiResponse } from "next";
import { Categories, ICategory } from "../../src/categories";
import { TIcsEvent, TIcsEventWrite } from "../../src/event";
import { getEventsFromIcsUrl } from "../../src/kircheMvClient/getEventsFromIcsUrl";
import { getIcsUrlByCategory } from "../../src/kircheMvClient/getIcsUrlByCategory";
import { addEventDetails } from "../../src/kircheMvClient/fetchEventDetails/addEventDetails";
import { describeRequestError } from "../../src/kircheMvClient/describeRequestError";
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

  // Two requests per feed: the event page (it holds the current export link)
  // and the export itself. Stop after the first failure and never answer with
  // an empty calendar, subscribers would drop all their events.
  let events: any[];
  try {
    const icsUrl: string = await getIcsUrlByCategory(
      currentCategory.externalId
    );
    events = await getEventsFromIcsUrl(icsUrl);
    if (events.length === 0) throw new Error("export contains no events");
  } catch (error) {
    const reason: string = describeRequestError(error);
    console.error(`kirche-mv.de not available: ${reason}`);
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({
      status: 502,
      message: `kirche-mv.de not available: ${reason}`,
    });
    return;
  }

  // Detail pages cost one request per event (several hundred per feed), so
  // they stay off unless the operator of kirche-mv.de agreed to it.
  if (process.env.FETCH_EVENT_DETAILS === "true") {
    await addEventDetails(events);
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
