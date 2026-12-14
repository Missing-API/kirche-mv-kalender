import axios from "axios";
import { USER_AGENT } from "./requestIdentity";

export const fetchIcsExport = async (icsUrl: string): Promise<string> => {
  const { data } = await axios.get<string>(icsUrl, {
    headers: { "User-Agent": USER_AGENT },
    timeout: 60000,
  });
  if (!String(data).includes("BEGIN:VCALENDAR")) {
    throw new Error("answer is no calendar");
  }
  return data;
};
