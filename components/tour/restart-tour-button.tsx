"use client";

import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProductTour } from "./product-tour-provider";

export function RestartTourButton() {
  const { restart, active } = useProductTour();
  return <Button type="button" variant="outline" onClick={restart} disabled={active}><Play /> Mulai Product Tour</Button>;
}
