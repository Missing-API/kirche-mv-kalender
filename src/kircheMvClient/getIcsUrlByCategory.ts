import axios from "axios";
import { organizerBaseUrl } from "../constants";
import { USER_AGENT } from "./requestIdentity";
const cheerio = require("cheerio");

export const getIcsUrlByCategory = async (
  categoryId: number
): Promise<string> => {
  const eventPageUrl = new URL(`${organizerBaseUrl}aktuell/veranstaltungen`);
  // set category id
  eventPageUrl.searchParams.append(
    "tx_cal_controller[category]",
    categoryId.toString()
  );

  eventPageUrl.searchParams.append("no_cache", "1");

  // set from date
  const today: Date = new Date();
  const todayAsString: string = today.toLocaleDateString("de-de", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  eventPageUrl.searchParams.append(
    "tx_cal_controller[start_day]",
    todayAsString
  );
  // set end date
  const inThreeMonths: Date = new Date();
  inThreeMonths.setMonth(inThreeMonths.getMonth() + 3);
  const inThreeMonthsAsString: string = inThreeMonths.toLocaleDateString(
    "de-de",
    { day: "2-digit", month: "2-digit", year: "numeric" }
  );
  eventPageUrl.searchParams.append(
    "tx_cal_controller[end_day]",
    inThreeMonthsAsString
  );

  console.debug("event page url: " + eventPageUrl.toString());
  // query kirche-mv.de, errors are handled by the caller
  const { data } = await axios.get<any>(
    eventPageUrl.toString(),
    { headers: { "User-Agent": USER_AGENT }, timeout: 20000 }
  );
  const $ = cheerio.load(data);
  const icsLink: string | undefined = $(
    ".export_dropdown a[title='Formatierte Daten zB für einen Import in einen Kalender']"
  ).attr("href");
  if (!icsLink) throw new Error("no ics export link on the event page");

  const icsUrl: URL = new URL(icsLink, organizerBaseUrl);
  console.debug("ics url: " + icsUrl.toString());
  return icsUrl.toString();
};
