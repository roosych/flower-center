import { notFound } from "next/navigation";

/** Any address the site does not have: our own "not found" page inside the site (else Next's bare one in English). */
export default function UnknownPage() {
  notFound();
}
