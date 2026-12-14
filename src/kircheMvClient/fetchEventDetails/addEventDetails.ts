import { TIcsEvent } from "../../event";
import { enrichEventsWithDetails } from "./enrichEventsWithDetails";

/** Adds description, image and attachment from the detail page to each event. */
export const addEventDetails = async (events: TIcsEvent[]): Promise<void> => {
  const eventsForEnrichment = events
    .filter((event) => event.url)
    .sort((a, b) => a.uid.localeCompare(b.uid))
    .map(({ uid, url }) => ({ uid, url }));
  const details = await enrichEventsWithDetails(eventsForEnrichment, 5, 2000);

  events.forEach((event) => {
    const enriched = details.get(event.uid);
    if (!enriched) return;
    event.detailedDescription = enriched.description;
    event.imageUrl = enriched.imageUrl;
    event.attachmentUrl = enriched.attachmentUrl;
  });
};
