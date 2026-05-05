import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/incidents/$id")({
  component: () => <Outlet />,
});
