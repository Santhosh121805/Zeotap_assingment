import { createFileRoute } from "@tanstack/react-router";
import { RCAPage } from "@/pages/RCAPage";

export const Route = createFileRoute("/incidents/$id/rca")({
  component: RCAPage,
});
