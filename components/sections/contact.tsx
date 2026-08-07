"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Loader2, Send, Sparkles } from "lucide-react";
import { useSite } from "@/components/site-provider";
import { Reveal } from "@/components/motion";
import { SectionHeading } from "@/components/section-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Status = "idle" | "sending" | "success" | "error";

export function Contact() {
  const { email, githubUsername, location } = useSite();
  const [status, setStatus] = React.useState<Status>("idle");
  const [message, setMessage] = React.useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const payload = {
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? ""),
      message: String(data.get("message") ?? ""),
    };
    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("request failed");
      setStatus("success");
      setMessage("");
      form.reset();
    } catch {
      // Fall back to the visitor's mail client.
      const subject = encodeURIComponent(`Contact from ${payload.name || "your portfolio"}`);
      const body = encodeURIComponent(`${payload.message}\n\n— ${payload.name} (${payload.email})`);
      window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
      setStatus("success");
      setMessage("");
    }
  }

  return (
    <section id="contact" className="relative scroll-mt-24 py-24">
      <div
        className="pointer-events-none absolute bottom-0 right-0 size-[28rem] rounded-full bg-cyan-400/10 blur-[140px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Contact"
          title="Let's build something together"
          description="Have a project in mind, a role to fill, or just want to say hi? My inbox is always open."
        />

        <div className="mx-auto grid max-w-4xl gap-6 lg:grid-cols-[1fr_1.2fr]">
          <Reveal>
            <Card className="h-full p-6">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-500/25">
                  <Sparkles className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">Currently available</p>
                  <p className="text-sm text-muted-foreground">I usually reply within 24 hours</p>
                </div>
              </div>

              <dl className="mt-6 space-y-4 text-sm">
                <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
                  <dt className="text-muted-foreground">Email</dt>
                  <dd>
                    <a
                      href={`mailto:${email}`}
                      className="font-medium hover:text-primary"
                      rel="noopener noreferrer"
                    >
                      {email}
                    </a>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
                  <dt className="text-muted-foreground">GitHub</dt>
                  <dd>
                    <a
                      href={`https://github.com/${githubUsername}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium hover:text-primary"
                    >
                      @{githubUsername}
                    </a>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
                  <dt className="text-muted-foreground">Location</dt>
                  <dd className="font-medium">{location}</dd>
                </div>
              </dl>
            </Card>
          </Reveal>

          <Reveal delay={0.1}>
            <Card className="h-full p-6">
              <form onSubmit={onSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" name="name" placeholder="Ada Lovelace" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="ada@example.com"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="message">Message</Label>
                  <Textarea
                    id="message"
                    name="message"
                    placeholder="Tell me about your project…"
                    className="min-h-[140px]"
                    required
                  />
                </div>
                <Button
                  type="submit"
                  variant="gradient"
                  className="w-full"
                  disabled={status === "sending"}
                >
                  {status === "sending" ? (
                    <>
                      <Loader2 className="animate-spin" />
                      Sending…
                    </>
                  ) : (
                    <>
                      <Send />
                      Send message
                    </>
                  )}
                </Button>
                <AnimatePresence>
                  {status === "success" && (
                    <motion.p
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className={cn(
                        "flex items-center gap-2 text-sm text-emerald-500"
                      )}
                      role="status"
                    >
                      <CheckCircle2 className="size-4" />
                      {message || "Message sent — thank you!"}
                    </motion.p>
                  )}
                  {status === "error" && (
                    <motion.p
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-2 text-sm text-destructive"
                      role="alert"
                    >
                      Something went wrong — your email client should have opened instead.
                    </motion.p>
                  )}
                </AnimatePresence>
              </form>
            </Card>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
