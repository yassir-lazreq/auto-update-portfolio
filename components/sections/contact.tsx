"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Loader2, Send, Sparkles } from "lucide-react";
import { useSite } from "@/components/site-provider";
import { useI18n } from "@/lib/i18n";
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
  const { t } = useI18n();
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
      const subject = encodeURIComponent(
        t("contact.mailSubject", { name: payload.name || "your portfolio" })
      );
      const body = encodeURIComponent(`${payload.message}\n\n— ${payload.name} (${payload.email})`);
      window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
      setStatus("success");
      setMessage("");
    }
  }

  return (
    <section id="contact" className="relative scroll-mt-24 overflow-hidden py-24">
      <div
        className="pointer-events-none absolute bottom-0 right-0 size-[28rem] rounded-full bg-primary/10 blur-[150px]"
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow={t("contact.eyebrow")}
          title={t("contact.title")}
          description={t("contact.description")}
        />

        <div className="mx-auto grid max-w-4xl gap-6 lg:grid-cols-[1fr_1.2fr]">
          <Reveal className="min-w-0">
            <Card className="h-full p-6">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-lg shadow-primary/15">
                  <Sparkles className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">{t("contact.available")}</p>
                  <p className="text-sm text-muted-foreground">{t("contact.replyTime")}</p>
                </div>
              </div>

              <dl className="mt-6 space-y-4 text-sm">
                <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
                  <dt className="text-muted-foreground">{t("contact.email")}</dt>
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
                  <dt className="text-muted-foreground">{t("contact.github")}</dt>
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
                  <dt className="text-muted-foreground">{t("contact.location")}</dt>
                  <dd className="font-medium">{location}</dd>
                </div>
              </dl>
            </Card>
          </Reveal>

          <Reveal delay={0.1} className="min-w-0">
            <Card className="h-full p-6">
              <form onSubmit={onSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">{t("contact.name")}</Label>
                    <Input id="name" name="name" placeholder={t("contact.namePlaceholder")} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">{t("contact.email")}</Label>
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
                  <Label htmlFor="message">{t("contact.message")}</Label>
                  <Textarea
                    id="message"
                    name="message"
                    placeholder={t("contact.messagePlaceholder")}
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
                      {t("contact.sending")}
                    </>
                  ) : (
                    <>
                      <Send />
                      {t("contact.send")}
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
                        "flex items-center gap-2 text-sm text-primary"
                      )}
                      role="status"
                    >
                      <CheckCircle2 className="size-4" />
                      {message || t("contact.success")}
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
                      {t("contact.error")}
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
