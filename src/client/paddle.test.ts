import { beforeEach, describe, expect, it, vi } from 'vitest';

const loadScript = vi.fn();
vi.mock('./load-script', () => ({ loadScript }));

function paddleStub() {
  return { Environment: { set: vi.fn() }, Initialize: vi.fn(), Setup: vi.fn(), PricePreview: vi.fn(), Checkout: { open: vi.fn() } };
}

describe('paddle', () => {
  beforeEach(() => {
    vi.resetModules();
    loadScript.mockReset();
  });

  it('loads and initializes Paddle Billing once for two calls', async () => {
    const stub = paddleStub();
    loadScript.mockImplementation(async () => {
      window.Paddle = stub;
    });
    const { loadPaddleBilling } = await import('./paddle');
    const first = await loadPaddleBilling({ token: 't', sandbox: true });
    const second = await loadPaddleBilling({ token: 't', sandbox: true });
    expect(first).toBe(second);
    expect(loadScript).toHaveBeenCalledTimes(1);
    expect(stub.Environment.set).toHaveBeenCalledWith('sandbox');
    expect(stub.Initialize).toHaveBeenCalledWith({ token: 't' });
  });

  it("hands the owning flow's callback the checkout events", async () => {
    const stub = paddleStub();
    loadScript.mockImplementation(async () => {
      window.Paddle = stub;
    });
    const { loadPaddleBilling } = await import('./paddle');
    const eventCallback = vi.fn();
    await loadPaddleBilling({ token: 't', sandbox: false, eventCallback });
    expect(stub.Environment.set).not.toHaveBeenCalled();
    const { eventCallback: registered } = stub.Initialize.mock.calls[0][0];
    registered({ name: 'checkout.completed' });
    registered({ name: 'checkout.closed' });
    expect(eventCallback.mock.calls).toEqual([[{ name: 'checkout.completed' }], [{ name: 'checkout.closed' }]]);
  });

  it('loads Billing after Classic in the same document', async () => {
    const classicStub = paddleStub();
    const billingStub = paddleStub();
    loadScript.mockImplementation(async (src: string) => {
      window.Paddle = src.includes('/v2/') ? billingStub : classicStub;
    });
    const { loadPaddleBilling, loadPaddleClassic } = await import('./paddle');
    expect(await loadPaddleClassic({ vendor: 42, sandbox: false })).toBe(classicStub);
    expect(classicStub.Setup).toHaveBeenCalledWith({ vendor: 42 });
    expect(await loadPaddleBilling({ token: 't', sandbox: false })).toBe(billingStub);
    expect(billingStub.Initialize).toHaveBeenCalled();
  });

  it('retries a failed load', async () => {
    const stub = paddleStub();
    loadScript.mockRejectedValueOnce(new Error('offline')).mockImplementation(async () => {
      window.Paddle = stub;
    });
    const { loadPaddleBilling } = await import('./paddle');
    await expect(loadPaddleBilling({ token: 't', sandbox: false })).rejects.toThrow('offline');
    expect(await loadPaddleBilling({ token: 't', sandbox: false })).toBe(stub);
  });

  it('retries a failed Classic load', async () => {
    const stub = paddleStub();
    loadScript.mockRejectedValueOnce(new Error('offline')).mockImplementation(async () => {
      window.Paddle = stub;
    });
    const { loadPaddleClassic } = await import('./paddle');
    await expect(loadPaddleClassic({ vendor: 42, sandbox: false })).rejects.toThrow('offline');
    expect(await loadPaddleClassic({ vendor: 42, sandbox: false })).toBe(stub);
  });

  it('retries a failed initialization', async () => {
    const stub = paddleStub();
    stub.Initialize.mockImplementationOnce(() => {
      throw new Error('init');
    });
    loadScript.mockImplementation(async () => {
      window.Paddle = stub;
    });
    const { loadPaddleBilling } = await import('./paddle');
    await expect(loadPaddleBilling({ token: 't', sandbox: false })).rejects.toThrow('init');
    expect(await loadPaddleBilling({ token: 't', sandbox: false })).toBe(stub);
    expect(stub.Initialize).toHaveBeenCalledTimes(2);
  });

  it.each([
    [180, 18, 2],
    [144, 15, 2],
    [179.9, 17.99, 2],
    [211.27, 21.12, 2],
    [110, 10, 0],
    [120, 10, 0],
    [150, 10, 0],
  ])('counts the months %s a year saves over %s a month as %s', async (yearly, monthly, months) => {
    const { monthsFree } = await import('./paddle');
    expect(monthsFree(yearly, monthly)).toBe(months);
  });
});
