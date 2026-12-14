import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function Offline() {
  return (
    <main style={{ maxWidth: 460, margin: "0 auto", padding: 24 }}>
      <Card className="mt-[60px] text-center">
        <CardContent>
          <div style={{ fontSize: 40 }}>●</div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Nuqta works offline</h1>
          <p className="sub" style={{ color: "var(--text-muted)" }}>
            Your queued scans will send when the connection returns.
          </p>
          <Button asChild className="mt-3">
            <Link href="/">Back to Nuqta</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
