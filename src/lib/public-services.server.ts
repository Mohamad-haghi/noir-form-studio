import { createServerFn } from "@tanstack/react-start";

import { getDatabase } from "@/lib/db/client.server";

export type PublicService = {
  id: string;
  index: string;
  name: string;
  description: string;
  duration: number;
};

/**
 * The public catalog is read from the same database rows managed by the owner
 * panel. Inactive services are intentionally omitted from the public website.
 */
export const getPublicServices = createServerFn({ method: "GET" }).handler(async () => {
  const sql = getDatabase();
  const rows = await sql`
    SELECT
      id,
      name,
      description,
      duration_minutes AS duration
    FROM services
    WHERE is_active = TRUE
    ORDER BY sort_order ASC, name ASC
  `;

  return rows.map((service, index) => ({
    id: service["id"],
    index: String(index + 1).padStart(2, "0"),
    name: service["name"],
    description: service["description"],
    duration: service["duration"],
  })) satisfies PublicService[];
});
