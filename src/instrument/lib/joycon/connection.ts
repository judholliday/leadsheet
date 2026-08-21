import { normalizePacket, sideFromDevice } from './normalize';
import type { ControllerSnapshot, JoyConSide } from '../../types';

const NINTENDO_VENDOR_ID = 0x057e;

/**
 * The slice of the joy-con-webhid controller classes we actually use. Kept
 * structural so the library can stay behind a dynamic import.
 */
interface JoyConLike {
  device: HIDDevice;
  open(): Promise<void>;
  rumble(lowFrequency: number, highFrequency: number, amplitude: number): Promise<void>;
  setLED(index: number): Promise<void>;
  setLEDState(state: number): Promise<void>;
  enableVibration(): Promise<void>;
  enableStandardFullMode(): Promise<void>;
  enableIMUMode(): Promise<void>;
  enableUSBHIDJoystickReport(): Promise<void>;
  addEventListener(type: string, listener: (event: Event) => void): void;
}

interface JoyConModule {
  connectJoyCon: () => Promise<void>;
  connectedJoyCons: Map<number, JoyConLike>;
  JoyConLeft: new (device: HIDDevice) => JoyConLike;
  JoyConRight: new (device: HIDDevice) => JoyConLike;
  GeneralController: new (device: HIDDevice) => JoyConLike;
}

export interface ConnectedController {
  id: number;
  side: JoyConSide;
  productName: string;
  battery: string | null;
}

export function isWebHidSupported(): boolean {
  return typeof navigator !== 'undefined' && 'hid' in navigator;
}

/**
 * Owns the WebHID lifecycle: loading the driver, adopting controllers, and
 * fanning normalized packets out to a single subscriber.
 *
 * The driver module attaches `navigator.hid` listeners as an import side
 * effect, so it is imported lazily and only where WebHID actually exists.
 */
export class JoyConHub {
  private module: JoyConModule | null = null;
  private wired = new Map<HIDDevice, { id: number; instance: JoyConLike; side: JoyConSide }>();
  /** Instances we have already subscribed to, so a remount cannot double-fire notes. */
  private listening = new WeakSet<object>();
  private nextId = 0;
  private pollTimer: number | null = null;

  private onPacket: ((snapshot: ControllerSnapshot) => void) | null = null;
  private onControllersChanged: ((controllers: ConnectedController[]) => void) | null = null;
  private onError: ((message: string) => void) | null = null;

  /** Subscribe to controller output. Replaces any previous handlers. */
  setHandlers(handlers: {
    onPacket?: (snapshot: ControllerSnapshot) => void;
    onControllersChanged?: (controllers: ConnectedController[]) => void;
    onError?: (message: string) => void;
  }): void {
    this.onPacket = handlers.onPacket ?? null;
    this.onControllersChanged = handlers.onControllersChanged ?? null;
    this.onError = handlers.onError ?? null;
  }

  private latestBattery = new Map<number, string | null>();

  private async load(): Promise<JoyConModule> {
    if (!isWebHidSupported()) {
      throw new Error('This browser does not support WebHID. Chrome or Edge is required.');
    }
    if (!this.module) {
      this.module = (await import('joy-con-webhid')) as unknown as JoyConModule;
    }
    return this.module;
  }

  /**
   * Adopt controllers the user has already granted access to, then watch for
   * new ones. The driver only auto-adopts on DOMContentLoaded, which has long
   * passed by the time React mounts, so previously paired devices are picked
   * up here instead.
   */
  async start(): Promise<void> {
    const module = await this.load();

    const devices = await navigator.hid.getDevices();
    for (const device of devices) {
      if (device.vendorId !== NINTENDO_VENDOR_ID) continue;
      await this.adopt(device, module);
    }

    this.syncFromDriver(module);

    if (this.pollTimer === null) {
      // The driver exposes no event when it adopts a controller, so poll its
      // registry. Reconnects are rare, and the diff is a handful of entries.
      this.pollTimer = window.setInterval(() => {
        this.syncFromDriver(module);
      }, 500);
    }
  }

  /** Show the browser's device picker. Must be called from a user gesture. */
  async requestDevice(): Promise<void> {
    const module = await this.load();
    try {
      await module.connectJoyCon();
    } catch (error) {
      this.onError?.(error instanceof Error ? error.message : String(error));
      return;
    }
    this.syncFromDriver(module);
  }

  /** Wire up any controller the driver has adopted that we have not seen yet. */
  private syncFromDriver(module: JoyConModule): void {
    let changed = false;
    for (const instance of module.connectedJoyCons.values()) {
      if (!instance?.device || this.wired.has(instance.device)) continue;
      this.wire(instance);
      changed = true;
    }

    // Drop controllers whose device has gone away.
    for (const [device, entry] of [...this.wired]) {
      const stillPresent = [...module.connectedJoyCons.values()].some((item) => item.device === device);
      if (!stillPresent && !device.opened) {
        this.wired.delete(device);
        this.latestBattery.delete(entry.id);
        changed = true;
      }
    }

    if (changed) this.emitControllers();
  }

  /**
   * Bring up a device the driver has not claimed. Mirrors the driver's own
   * initialization sequence: open, then enable full reports and the IMU.
   */
  private async adopt(device: HIDDevice, module: JoyConModule): Promise<void> {
    if (this.wired.has(device)) return;
    // If the driver already owns it, let syncFromDriver pick it up instead so
    // we never end up with two instances reading one device.
    const alreadyOwned = [...module.connectedJoyCons.values()].some((item) => item.device === device);
    if (alreadyOwned) return;

    try {
      const Ctor =
        device.productId === 0x2006
          ? module.JoyConLeft
          : device.productId === 0x2007 && device.productName === 'Joy-Con (R)'
            ? module.JoyConRight
            : module.GeneralController;

      const instance = new Ctor(device);
      await instance.open();
      await instance.enableUSBHIDJoystickReport();
      await instance.enableStandardFullMode();
      await instance.enableIMUMode();
      this.wire(instance);
      this.emitControllers();
    } catch (error) {
      this.onError?.(
        `Could not initialize ${device.productName || 'controller'}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private wire(instance: JoyConLike): void {
    const device = instance.device;
    const id = this.nextId;
    this.nextId += 1;
    const side = sideFromDevice(device);

    this.wired.set(device, { id, instance, side });

    // React may mount this twice; attaching the input listener a second time
    // would play every note twice.
    if (this.listening.has(instance)) return;
    this.listening.add(instance);

    // Player LEDs double as a connection indicator on the hardware itself.
    void instance.setLED(id % 4).catch(() => undefined);
    void instance.enableVibration().catch(() => undefined);

    instance.addEventListener('hidinput', (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail) return;
      const snapshot = normalizePacket(detail, {
        id,
        productName: device.productName ?? 'Controller',
        side,
      });
      if (snapshot.battery !== this.latestBattery.get(id)) {
        this.latestBattery.set(id, snapshot.battery);
        this.emitControllers();
      }
      this.onPacket?.(snapshot);
    });
  }

  private emitControllers(): void {
    const list: ConnectedController[] = [...this.wired.values()].map((entry) => ({
      id: entry.id,
      side: entry.side,
      productName: entry.instance.device.productName ?? 'Controller',
      battery: this.latestBattery.get(entry.id) ?? null,
    }));
    this.onControllersChanged?.(list);
  }

  /**
   * Show which instrument a hand is holding on the player LEDs, so the
   * mapping is visible on the hardware without looking at the screen.
   */
  indicate(controllerId: number, index: number): void {
    for (const entry of this.wired.values()) {
      if (entry.id !== controllerId) continue;
      void entry.instance.setLEDState(1 << (index % 4)).catch(() => undefined);
    }
  }

  /** Short haptic tick, used as note feedback. */
  pulse(controllerId: number, amplitude = 0.35): void {
    for (const entry of this.wired.values()) {
      if (entry.id !== controllerId) continue;
      void entry.instance.rumble(160, 320, amplitude).catch(() => undefined);
      window.setTimeout(() => {
        void entry.instance.rumble(160, 320, 0).catch(() => undefined);
      }, 45);
    }
  }

  stop(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    // Deliberately keeps `wired` intact: the controllers are still open, and
    // clearing it would re-wire them (and re-attach listeners) on remount.
  }
}
