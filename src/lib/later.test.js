import { later, fetchWithin } from "./later";

describe("later", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("정한 시간 뒤에 실행", () => {
    const fn = jest.fn();
    later(fn, 1500);
    jest.advanceTimersByTime(1499);
    expect(fn).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    if (typeof window.requestIdleCallback !== "function") expect(fn).toHaveBeenCalledTimes(1);
  });

  test("취소하면 실행하지 않음", () => {
    const fn = jest.fn();
    const cancel = later(fn, 1000);
    cancel();
    jest.advanceTimersByTime(5000);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("fetchWithin", () => {
  const orig = global.fetch;
  afterEach(() => {
    global.fetch = orig;
    jest.useRealTimers();
  });

  test("시간 안에 오면 그대로 돌려줌", async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: true }));
    await expect(fetchWithin("/api/x", {}, 1000)).resolves.toEqual({ ok: true });
    expect(global.fetch.mock.calls[0][1].signal).toBeDefined();
  });

  test("시간이 지나면 포기(중단)", async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn(
      (u, init) =>
        new Promise((ok, no) => {
          init.signal.addEventListener("abort", () => no(new Error("aborted")));
        })
    );
    const p = fetchWithin("/api/x", {}, 1000);
    jest.advanceTimersByTime(1000);
    await expect(p).rejects.toThrow("aborted");
  });
});
