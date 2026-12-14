/**
 * What a classifier decided, in the Test panel: its label and confidence, or
 * that it hesitated, and whether it read only the start of a long text.
 */
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import ExecutionPanel from "@/components/workflow-studio/ExecutionPanel";
import { applyRunEvent, createRunState } from "@/lib/workflowRunState";
import { replayStates } from "@/lib/workflowReplay";
import en from "../../../../messages/en.json";
import fr from "../../../../messages/fr.json";

function run(events) {
  return events.reduce(applyRunEvent, createRunState());
}

function panel(runState) {
  return render(
    <ExecutionPanel
      open
      onToggle={() => {}}
      payloadText="{}"
      onPayloadTextChange={() => {}}
      payloadError={null}
      isRunning
      runState={runState}
      onRun={() => {}}
      onCancel={() => {}}
    />,
  );
}

const complete = (classification) => ({ event: "node_complete", node_id: "c", output: "x", duration_ms: 2, classification });

describe("classifier result in the Test panel", () => {
  it("keeps the classification on a live run and on a reopened one", () => {
    const classification = { label: "invoice", confidence: 0.82, uncertain: false, route: "invoice" };
    const events = [{ event: "run_started" }, { event: "node_start", node_id: "c" }, complete(classification)];
    expect(run(events).timeline[0].classification).toEqual(classification);
    expect(replayStates(events).at(-1).timeline[0].classification).toEqual(classification);
    // Inside a loop, too.
    const inner = run([{ ...complete(classification), node_id: "loop.c", iteration: 0 }]);
    expect(inner.timeline[0].iterations[0][0].classification).toEqual(classification);
  });

  it("shows the label and the confidence", () => {
    panel(run([complete({ label: "invoice", confidence: 0.82, uncertain: false, route: "invoice" })]));
    expect(screen.getByText("Classified: invoice (confidence 0.82)")).toBeInTheDocument();
  });

  it("says when it hesitated, with its best guess", () => {
    panel(run([complete({ label: null, confidence: 0.31, uncertain: true, best_guess: "refund", route: "uncertain" })]));
    expect(screen.getByText("Uncertain (confidence 0.31), best guess: refund")).toBeInTheDocument();
  });

  it("says it hesitated without a best guess", () => {
    panel(run([complete({ label: null, confidence: 0.2, uncertain: true, route: "uncertain" })]));
    expect(screen.getByText("Uncertain (confidence 0.2)")).toBeInTheDocument();
  });

  it("shows the hesitation next to the error when no uncertain branch is connected", () => {
    panel(
      run([
        {
          event: "node_error",
          node_id: "c",
          code: "classifier_uncertain",
          params: { node: "c", best_guess: "refund" },
          classification: { label: null, confidence: 0.31, uncertain: true, best_guess: "refund" },
        },
      ]),
    );
    expect(screen.getByText("Uncertain (confidence 0.31), best guess: refund")).toBeInTheDocument();
    expect(screen.getByText(/Classifier c hesitates \(best guess: refund\)/)).toBeInTheDocument();
  });

  it("shows the decision of a classifier inside a loop", () => {
    panel(
      run([
        { event: "node_start", node_id: "loop", type: "loop" },
        { ...complete({ label: "invoice", confidence: 0.82, uncertain: false, route: "invoice" }), node_id: "loop.c", iteration: 0 },
      ]),
    );
    expect(screen.getByText("c")).toBeInTheDocument();
    expect(screen.getByText("Classified: invoice (confidence 0.82)")).toBeVisible();
  });

  it("says when only the start of the text was classified", () => {
    panel(run([complete({ label: "invoice", confidence: 0.9, uncertain: false, truncated: true, original_length: 30000 })]));
    expect(screen.getByText(/only the start of the text was classified \(30,000 characters in all\)/i)).toBeInTheDocument();
  });

  it("says nothing about a cut unless truncated is true", () => {
    panel(run([complete({ label: "invoice", confidence: 0.9, uncertain: false, original_length: 30000 })]));
    expect(screen.getByText(/^Classified: invoice/)).toBeInTheDocument();
    expect(screen.queryByText(/only the start/i)).not.toBeInTheDocument();
  });

  it("shows nothing for a node without classification", () => {
    panel(run([{ event: "node_complete", node_id: "t", output: 1, duration_ms: 1 }]));
    expect(screen.queryByText(/classified/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/uncertain/i)).not.toBeInTheDocument();
  });

  it("has every new message in English and French", () => {
    for (const key of ["classified", "classifiedUncertain", "classifiedUncertainGuess", "classificationClipped"]) {
      expect(en.WorkflowExecutionPanel[key]).toBeTruthy();
      expect(fr.WorkflowExecutionPanel[key]).toBeTruthy();
    }
  });
});
