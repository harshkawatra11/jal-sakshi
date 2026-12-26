import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";

export default function config(phase: string): NextConfig {
  // Development talks to the service on this machine. A production build must be told where it is.
  const api =
    process.env.NEXT_PUBLIC_API_URL || (phase === PHASE_DEVELOPMENT_SERVER ? "http://localhost:8000" : "");
  if (!api && phase === PHASE_PRODUCTION_BUILD) {
    throw new Error("NEXT_PUBLIC_API_URL is not set. Give the address of the JAL SAKSHI service, then build again.");
  }
  return {
    env: { NEXT_PUBLIC_API_URL: api },
    agentRules: false,
    cacheComponents: true,
    partialPrefetching: true,
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };
}
