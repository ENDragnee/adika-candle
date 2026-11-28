import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it } from "vitest";
import {
  MutationErrorSurface,
  QueryErrorSurface,
  ShouldRetryQuery,
} from "../error-policy";

function HttpError(status: number) {
  const error = new AxiosError("failed");
  error.response = {
    status,
    statusText: "",
    data: {},
    headers: {},
    config: { headers: new AxiosHeaders() },
  };
  return error;
}

const NETWORK = new AxiosError("Network Error");

describe("QueryErrorSurface", () => {
  it("sends a 401 to sign-in, whatever the query", () => {
    expect(QueryErrorSurface(HttpError(401), { hasData: true })).toBe(
      "SESSION",
    );
    expect(
      QueryErrorSurface(HttpError(401), { hasData: false, critical: false }),
    ).toBe("SESSION");
  });

  it("shows the error page when the page's main data can't load", () => {
    for (const error of [
      HttpError(500),
      HttpError(403),
      HttpError(404),
      NETWORK,
    ]) {
      expect(QueryErrorSurface(error, { hasData: false })).toBe("PAGE");
    }
  });

  it("only toasts a failed background refetch", () => {
    expect(QueryErrorSurface(HttpError(500), { hasData: true })).toBe("TOAST");
  });

  it("only toasts a non-critical query's first load", () => {
    expect(
      QueryErrorSurface(HttpError(500), { hasData: false, critical: false }),
    ).toBe("TOAST");
  });
});

describe("MutationErrorSurface", () => {
  it("toasts validation and server errors", () => {
    expect(MutationErrorSurface(HttpError(400), {})).toBe("TOAST");
    expect(MutationErrorSurface(HttpError(409), {})).toBe("TOAST");
    expect(MutationErrorSurface(HttpError(500), {})).toBe("TOAST");
  });

  it("leaves silent mutations to their caller", () => {
    expect(MutationErrorSurface(HttpError(409), { silentError: true })).toBe(
      "INLINE",
    );
  });

  it("still handles a 401 centrally for silent mutations", () => {
    expect(MutationErrorSurface(HttpError(401), { silentError: true })).toBe(
      "SESSION",
    );
  });
});

describe("ShouldRetryQuery", () => {
  it("never retries a client error", () => {
    expect(ShouldRetryQuery(0, HttpError(404))).toBe(false);
  });

  it("retries server and network errors twice", () => {
    expect(ShouldRetryQuery(0, HttpError(503))).toBe(true);
    expect(ShouldRetryQuery(1, NETWORK)).toBe(true);
    expect(ShouldRetryQuery(2, NETWORK)).toBe(false);
  });
});
