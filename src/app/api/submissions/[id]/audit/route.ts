import { NextResponse } from "next/server";
import { getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { runFaseACompliance } from "@/services/agent/orchestrator";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    enforceRateLimit(request, "submission-audit");
    const { id } = await context.params;
    const store = getStore();
    const url = new URL(request.url);
    const wantsStream =
      url.searchParams.get("stream") === "1" ||
      (request.headers.get("accept") ?? "").includes("text/event-stream");

    if (wantsStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (event: string, data: unknown) => {
            controller.enqueue(
              encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
            );
          };
          try {
            const outcome = await runFaseACompliance({
              store,
              submissionId: id,
              triggerSource: "sse_live_audit",
              onEvent: (evt) => send(evt.event, evt.data),
            });
            send("final_payload", {
              run: outcome.run,
              submission: outcome.submission,
              approvalRequest: outcome.approvalRequest,
              cutFixDirective: outcome.cutFixDirective,
            });
          } catch (err) {
            send("error", {
              message: err instanceof Error ? err.message : "Audit streaming gagal.",
            });
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const outcome = await runFaseACompliance({
      store,
      submissionId: id,
      triggerSource: "api_audit",
    });

    return NextResponse.json(outcome, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
