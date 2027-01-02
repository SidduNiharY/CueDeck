"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { CueDeckMark } from "@/components/BrandMarks";
import { useCueDeck } from "@/lib/store";

function OAuthCallbackInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { completeOAuthLogin, signInDemo } = useCueDeck();

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const oauthCode = params.get("oauth_code");
    const err = params.get("error");
    const provider = params.get("provider");

    if (err) {
      const providerLabel =
        provider === "google"
          ? "Google"
          : provider === "github"
          ? "GitHub"
          : "OAuth";
      setStatus("error");
      setErrorMessage(
        err === "oauth_not_configured"
          ? `${providerLabel} credentials aren't configured on the API yet. Add GOOGLE_CLIENT_ID / GITHUB_CLIENT_ID to .env or continue in Demo Studio.`
          : `Sign-in could not complete (${err}). Please try again.`
      );
      return;
    }

    if (!oauthCode) {
      setStatus("error");
      setErrorMessage("Missing one-time OAuth authorization code.");
      return;
    }

    completeOAuthLogin(oauthCode)
      .then(() => {
        setStatus("success");
        setTimeout(() => router.replace("/"), 700);
      })
      .catch(() => {
        setStatus("error");
        setErrorMessage(
          "Could not exchange the OAuth code with the API. It may have expired."
        );
      });
  }, [params, completeOAuthLogin, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12 text-ink-primary">
      <div className="w-full max-w-[420px] rounded-[18px] border border-hairline bg-elevated p-7 shadow-floating text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-muted">
          {status === "loading" ? (
            <Loader2 className="h-5 w-5 animate-spin text-accent" />
          ) : status === "success" ? (
            <CheckCircle2 className="h-5 w-5 text-[#16A34A]" />
          ) : (
            <AlertCircle className="h-5 w-5 text-[#DC2626]" />
          )}
        </div>

        <div className="mt-4 flex items-center justify-center gap-2">
          <CueDeckMark className="h-5 w-5" />
          <span className="text-[13.5px] font-semibold tracking-[-0.02em]">
            CueDeck
          </span>
        </div>

        <h1 className="mt-3 font-serif text-[26px] font-medium leading-tight">
          {status === "loading"
            ? "Finishing sign-in…"
            : status === "success"
            ? "You're signed in"
            : "Sign-in interrupted"}
        </h1>

        <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
          {status === "loading"
            ? "Exchanging your one-time OAuth code for a secure session."
            : status === "success"
            ? "Redirecting you straight to your CueDeck library."
            : errorMessage}
        </p>

        {status === "error" && (
          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href="/auth"
              className="pressable inline-flex items-center justify-center gap-2 rounded-[10px] border border-hairline bg-surface px-4 py-2.5 text-[13px] font-semibold text-ink-primary hover:bg-surface-hover"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Sign In
            </Link>
            <button
              type="button"
              onClick={() => {
                signInDemo();
                router.replace("/");
              }}
              className="pressable rounded-[10px] bg-accent px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-accent-hover"
            >
              Continue in Demo Studio
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas text-ink-secondary text-[13px]">
          Finishing sign-in…
        </div>
      }
    >
      <OAuthCallbackInner />
    </Suspense>
  );
}
