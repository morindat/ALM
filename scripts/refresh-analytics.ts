import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

import { refreshAnalyticsRollups } from "../src/server/analytics-rollup";

async function main() {
  const result = await refreshAnalyticsRollups();
  console.log(`Analytics rollups refreshed for ${result.days} day(s).`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
