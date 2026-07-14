import type { Metadata } from "next";
import DollarHighwayGame from "./DollarHighwayGame";

export const metadata: Metadata = {
  title: "Dollar Highway City",
  description: "Drive changing highways, collect dollars, pay tolls, refuel, obey traffic lights, and build your dream garage.",
};

export default function Home() {
  return <DollarHighwayGame />;
}
