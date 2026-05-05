import { createFileRoute } from "@tanstack/react-router";
import { IncidentDetailPage } from "@/pages/IncidentDetailPage";

export const Route = createFileRoute("/incidents/$id/")({
  component: IncidentDetailPage,
});
