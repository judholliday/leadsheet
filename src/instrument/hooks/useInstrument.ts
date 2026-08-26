import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { JoyConHub, isWebHidSupported } from '../lib/joycon/connection';
import type { ConnectedController } from '../lib/joycon/connection';
import { InstrumentRouter } from '../lib/mapping/router';
import type { RoutedEvent } from '../lib/mapping/router';
import { AudioEngine } from '../lib/audio/engine';
import { DrumKit } from '../lib/audio/drumKit';
import type { DrumVoiceId } from '../lib/audio/drumKit';
import { DEFAULT_SYNTH_PARAMS, PRESETS, PolySynth } from '../lib/audio/synth';
import type { SynthParams } from '../lib/audio/synth';
import { DEFAULT_MELODIC, MelodicInstrument } from '../lib/instruments/melodic';
import type { MelodicConfig } from '../lib/instruments/melodic';
import { DEFAULT_DRUM_PADS, DrumPadsInstrument } from '../lib/instruments/drumPads';
import type { DrumPadConfig } from '../lib/instruments/drumPads';
import { AirDrumsInstrument, DEFAULT_AIR_DRUMS } from '../lib/instruments/airDrums';
import type { AirDrumConfig } from '../lib/instruments/airDrums';
import { MidiOutput } from '../lib/midi/output';
import type { MidiPortInfo } from '../lib/midi/output';
import { MidiEventSink } from '../lib/midi/sink';
import { HapticEngine } from '../lib/haptics/engine';
import { instrumentPatternId, keySignaturePatternId, listPatterns } from '../lib/haptics/patterns';
import type { HapticPattern } from '../lib/haptics/patterns';
import { EMPTY_LISTEN_STATE, ListenAnalyzer } from '../lib/listen/analyzer';
import type { ListenState, MicDevice } from '../lib/listen/analyzer';
import type { ControllerSnapshot } from '../types';

/** UI refresh rate for the live monitor, independent of the audio path. */
const MONITOR_FPS = 30;

export interface InstrumentInfo {
  id: string;
  label: string;
  description: string;
  motionDriven: boolean;
}

interface Rig {
  engine: AudioEngine;
  synth: PolySynth;
  kit: DrumKit;
  melodic: MelodicInstrument;
  drumPads: DrumPadsInstrument;
  airDrums: AirDrumsInstrument;
  router: InstrumentRouter;
}

/**
 * One rig and one hub per page.
 *
 * Both wrap inherently page-scoped resources - an AudioContext and the
 * WebHID device wiring - so module scope is their natural lifetime. It also
 * means a remount cannot open a second audio context or double-wire a
 * controller.
 */
let sharedRig: Rig | null = null;
let sharedHub: JoyConHub | null = null;
let sharedHaptics: HapticEngine | null = null;
let sharedListen: ListenAnalyzer | null = null;

function getRig(): Rig {
  if (!sharedRig) sharedRig = createRig();
  return sharedRig;
}

function getHub(): JoyConHub {
  if (!sharedHub) sharedHub = new JoyConHub();
  return sharedHub;
}

function getListen(): ListenAnalyzer {
  if (!sharedListen) sharedListen = new ListenAnalyzer(getRig().engine);
  return sharedListen;
}

function getHaptics(): HapticEngine {
  if (!sharedHaptics) {
    const hub = getHub();
    sharedHaptics = new HapticEngine((id, lowHz, highHz, amplitude) =>
      hub.rumbleRaw(id, lowHz, highHz, amplitude),
    );
  }
  return sharedHaptics;
}

function createRig(): Rig {
  const engine = new AudioEngine();
  const synth = new PolySynth(engine);
  const kit = new DrumKit(engine);

  const drumPads = new DrumPadsInstrument(kit);
  const airDrums = new AirDrumsInstrument(kit);
  const melodic = new MelodicInstrument(synth);

  const router = new InstrumentRouter();
  // Registration order is also the order the controller's switch button cycles.
  router.register(drumPads);
  router.register(airDrums);
  router.register(melodic);

  return { engine, synth, kit, melodic, drumPads, airDrums, router };
}

export interface UseInstrumentResult {
  webHidSupported: boolean;
  midiSupported: boolean;
  controllers: ConnectedController[];
  snapshots: Record<number, ControllerSnapshot>;
  audioReady: boolean;
  error: string | null;

  instruments: InstrumentInfo[];
  assignments: Record<number, string>;
  setAssignment: (controllerId: number, instrumentId: string) => void;
  lastEvent: RoutedEvent | null;

  melodicConfig: MelodicConfig;
  setMelodicConfig: (update: Partial<MelodicConfig>) => void;
  drumPadConfig: DrumPadConfig;
  setDrumPadConfig: (update: Partial<DrumPadConfig>) => void;
  airDrumConfig: AirDrumConfig;
  setAirDrumConfig: (update: Partial<AirDrumConfig>) => void;

  synthParams: SynthParams;
  presetId: string;
  applyPreset: (id: string) => void;
  setSynthParams: (update: Partial<SynthParams>) => void;
  drumLevels: Record<string, number>;
  setDrumLevel: (voice: DrumVoiceId, level: number) => void;
  masterVolume: number;
  setMasterVolume: (value: number) => void;
  hapticsEnabled: boolean;
  setHapticsEnabled: (value: boolean) => void;
  hapticIntensity: number;
  setHapticIntensity: (value: number) => void;
  hapticPatterns: HapticPattern[];
  previewHaptic: (patternId: string) => void;

  midiPorts: MidiPortInfo[];
  midiPortId: string | null;
  enableMidi: () => Promise<void>;
  selectMidiPort: (id: string | null) => void;

  listenSupported: boolean;
  listenActive: boolean;
  listenState: ListenState;
  micDevices: MicDevice[];
  micDeviceId: string | null;
  micEchoCancellation: boolean;
  setMicEchoCancellation: (value: boolean) => void;
  startListening: (deviceId?: string) => Promise<void>;
  stopListening: () => void;

  connect: () => Promise<void>;
  panic: () => void;
  /** Play a drum voice from the UI, for checking the kit without a controller. */
  auditionDrum: (voice: DrumVoiceId) => void;
}

export function useInstrument(): UseInstrumentResult {
  const webHidSupported = useMemo(() => isWebHidSupported(), []);
  const midiSupported = useMemo(() => MidiOutput.isSupported(), []);

  const rig = useMemo(() => getRig(), []);
  const hub = useMemo(() => getHub(), []);
  const haptics = useMemo(() => getHaptics(), []);
  const listen = useMemo(() => getListen(), []);
  const listenSupported = useMemo(() => ListenAnalyzer.isSupported(), []);
  const hapticPatterns = useMemo(() => {
    // Identity cues are generated on demand, so register one per instrument
    // slot up front or they would not appear until first used.
    getRig()
      .router.list()
      .forEach((_, index) => instrumentPatternId(index));
    return listPatterns();
  }, []);

  const midiOutRef = useRef<MidiOutput | null>(null);
  const midiSinkRef = useRef<MidiEventSink | null>(null);

  const [controllers, setControllers] = useState<ConnectedController[]>([]);
  const [snapshots, setSnapshots] = useState<Record<number, ControllerSnapshot>>({});
  const [audioReady, setAudioReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Record<number, string>>({});
  const [lastEvent, setLastEvent] = useState<RoutedEvent | null>(null);

  const [melodicConfig, setMelodicConfigState] = useState<MelodicConfig>(DEFAULT_MELODIC);
  const [drumPadConfig, setDrumPadConfigState] = useState<DrumPadConfig>(DEFAULT_DRUM_PADS);
  const [airDrumConfig, setAirDrumConfigState] = useState<AirDrumConfig>(DEFAULT_AIR_DRUMS);
  const [synthParams, setSynthParamsState] = useState<SynthParams>(DEFAULT_SYNTH_PARAMS);
  const [presetId, setPresetId] = useState('pluck');
  const [drumLevels, setDrumLevelsState] = useState<Record<string, number>>({});
  const [masterVolume, setMasterVolumeState] = useState(0.85);
  const [hapticsEnabled, setHapticsEnabledState] = useState(true);
  const [hapticIntensity, setHapticIntensityState] = useState(0.8);

  const [listenActive, setListenActive] = useState(false);
  const [listenState, setListenState] = useState<ListenState>(EMPTY_LISTEN_STATE);
  const [micDevices, setMicDevices] = useState<MicDevice[]>([]);
  const [micDeviceId, setMicDeviceId] = useState<string | null>(null);
  const [micEchoCancellation, setMicEchoCancellationState] = useState(false);
  const [midiPorts, setMidiPorts] = useState<MidiPortInfo[]>([]);
  const [midiPortId, setMidiPortId] = useState<string | null>(null);

  // Packets arrive at ~60Hz per controller and reach the audio path
  // synchronously. The UI samples them on a timer instead, so React never
  // renders between a hit and its sound.
  const pendingRef = useRef<Record<number, ControllerSnapshot>>({});
  const dirtyRef = useRef(false);
  // Mirrored into refs so the packet callback can read the latest values
  // without being re-registered on every settings change.
  const midiPortIdRef = useRef<string | null>(null);
  const controllersRef = useRef<ConnectedController[]>([]);

  useEffect(() => {
    controllersRef.current = controllers;
  }, [controllers]);

  useEffect(() => {
    midiPortIdRef.current = midiPortId;
  }, [midiPortId]);

  const instruments = useMemo<InstrumentInfo[]>(
    () =>
      rig.router.list().map((item) => ({
        id: item.id,
        label: item.label,
        description: item.description,
        motionDriven: item.motionDriven,
      })),
    [rig],
  );

  useEffect(() => {
    rig.router.setHandlers({
      onEvent: (routed) => {
        setLastEvent(routed);
        if (midiPortIdRef.current) midiSinkRef.current?.handle(routed);
        haptics.play(routed.event.controllerId, routed.event.kind === 'hit' ? 'drumHit' : 'note');
      },
      onAssignmentChanged: (controllerId, instrumentId, index) => {
        setAssignments((prev) => ({ ...prev, [controllerId]: instrumentId }));
        hub.indicate(controllerId, index);
        // Identity cue, so a switch made on the controller is recognisable
        // without looking at the screen.
        haptics.play(controllerId, instrumentPatternId(index));
      },
    });

    rig.melodic.setKeyChangeListener((controllerId, change, position) => {
      setMelodicConfigState((prev) => ({ ...prev, rootSemitone: position.semitone }));
      if (change.released) {
        // Confirm the landing key by its signature: n sharps or n flats.
        haptics.play(controllerId, keySignaturePatternId(position.accidentals, position.kind));
      } else {
        // A detent per step, pitched so sharpwards and flatwards feel different.
        haptics.play(controllerId, change.direction > 0 ? 'detentUp' : 'detentDown');
      }
    });

    rig.melodic.setContinuousListener((bend, cutoffScale, modCents) => {
      if (midiPortIdRef.current) midiSinkRef.current?.handleContinuous(bend, cutoffScale, modCents);
    });

    hub.setHandlers({
      onControllersChanged: setControllers,
      onError: setError,
      onPacket: (snapshot) => {
        rig.router.process(snapshot);
        pendingRef.current[snapshot.id] = snapshot;
        dirtyRef.current = true;
      },
    });

    haptics.start();
    listen.setHandler(setListenState);

    if (webHidSupported) {
      void hub.start().catch((err: unknown) => {
        setError(err instanceof Error ? err.message : String(err));
      });
    }

    const timer = window.setInterval(() => {
      if (!dirtyRef.current) return;
      dirtyRef.current = false;
      setSnapshots({ ...pendingRef.current });
    }, 1000 / MONITOR_FPS);

    return () => {
      window.clearInterval(timer);
      hub.stop();
      haptics.stop();
      listen.setHandler(null);
    };
  }, [haptics, hub, listen, rig, webHidSupported]);

  useEffect(() => {
    rig.melodic.setConfig(melodicConfig);
    midiOutRef.current?.setBendRange(melodicConfig.bendRange);
  }, [melodicConfig, rig]);

  useEffect(() => {
    rig.drumPads.setConfig(drumPadConfig);
  }, [drumPadConfig, rig]);

  useEffect(() => {
    rig.airDrums.setConfig(airDrumConfig);
  }, [airDrumConfig, rig]);

  useEffect(() => {
    rig.synth.setParams(synthParams);
  }, [synthParams, rig]);

  useEffect(() => {
    rig.engine.setVolume(masterVolume);
  }, [masterVolume, rig]);

  useEffect(() => {
    haptics.setEnabled(hapticsEnabled);
  }, [hapticsEnabled, haptics]);

  useEffect(() => {
    haptics.setIntensity(hapticIntensity);
  }, [hapticIntensity, haptics]);

  const connect = useCallback(async () => {
    setError(null);
    await rig.engine.resume();
    setAudioReady(true);
    await hub.requestDevice();
  }, [hub, rig]);

  const setAssignment = useCallback(
    (controllerId: number, instrumentId: string) => {
      rig.router.assign(controllerId, instrumentId);
    },
    [rig],
  );

  const setMelodicConfig = useCallback((update: Partial<MelodicConfig>) => {
    setMelodicConfigState((prev) => ({ ...prev, ...update }));
  }, []);

  const setDrumPadConfig = useCallback((update: Partial<DrumPadConfig>) => {
    setDrumPadConfigState((prev) => ({ ...prev, ...update }));
  }, []);

  const setAirDrumConfig = useCallback((update: Partial<AirDrumConfig>) => {
    setAirDrumConfigState((prev) => ({ ...prev, ...update }));
  }, []);

  const applyPreset = useCallback((id: string) => {
    const preset = PRESETS.find((item) => item.id === id);
    if (!preset) return;
    setPresetId(id);
    setSynthParamsState(preset.params);
  }, []);

  const setSynthParams = useCallback((update: Partial<SynthParams>) => {
    setSynthParamsState((prev) => ({ ...prev, ...update }));
  }, []);

  const setDrumLevel = useCallback(
    (voice: DrumVoiceId, level: number) => {
      rig.kit.setLevel(voice, level);
      setDrumLevelsState((prev) => ({ ...prev, [voice]: level }));
    },
    [rig],
  );

  const setMasterVolume = useCallback((value: number) => {
    setMasterVolumeState(value);
  }, []);

  const setHapticsEnabled = useCallback((value: boolean) => {
    setHapticsEnabledState(value);
  }, []);

  const setHapticIntensity = useCallback((value: number) => {
    setHapticIntensityState(value);
  }, []);

  /** Fire a cue on every connected controller, for trying the vocabulary out. */
  const previewHaptic = useCallback(
    (patternId: string) => {
      for (const controller of controllersRef.current) haptics.play(controller.id, patternId);
    },
    [haptics],
  );

  const enableMidi = useCallback(async () => {
    if (!MidiOutput.isSupported()) {
      setError('Web MIDI is not available in this browser.');
      return;
    }
    try {
      if (!midiOutRef.current) {
        midiOutRef.current = new MidiOutput(melodicConfig.bendRange);
        midiSinkRef.current = new MidiEventSink(midiOutRef.current);
      }
      const ports = await midiOutRef.current.init();
      setMidiPorts(ports);
      if (ports.length === 0) {
        setError('No MIDI outputs found. Create a virtual MIDI port (IAC on macOS, loopMIDI on Windows) and retry.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [melodicConfig.bendRange]);

  const selectMidiPort = useCallback((id: string | null) => {
    midiOutRef.current?.selectPort(id);
    setMidiPortId(id);
  }, []);

  const auditionDrum = useCallback(
    (voice: DrumVoiceId) => {
      void rig.engine.resume().then(() => rig.kit.trigger(voice, 0.9));
    },
    [rig],
  );

  const startListening = useCallback(
    async (deviceId?: string) => {
      setError(null);
      try {
        await listen.enable(deviceId ?? micDeviceId ?? undefined, micEchoCancellation);
        setListenActive(true);
        setMicDeviceId(deviceId ?? micDeviceId ?? null);
        // Device labels are blank until permission has been granted once, so
        // the list is only worth reading after the stream opens.
        setMicDevices(await listen.listDevices());
      } catch (err) {
        setListenActive(false);
        setError(
          err instanceof Error
            ? `Could not open the microphone: ${err.message}`
            : 'Could not open the microphone.',
        );
      }
    },
    [listen, micDeviceId, micEchoCancellation],
  );

  const stopListening = useCallback(() => {
    listen.disable();
    setListenActive(false);
  }, [listen]);

  const setMicEchoCancellation = useCallback((value: boolean) => {
    setMicEchoCancellationState(value);
  }, []);

  const panic = useCallback(() => {
    rig.router.reset();
    midiSinkRef.current?.allNotesOff();
  }, [rig]);

  return {
    webHidSupported,
    midiSupported,
    controllers,
    snapshots,
    audioReady,
    error,
    instruments,
    assignments,
    setAssignment,
    lastEvent,
    melodicConfig,
    setMelodicConfig,
    drumPadConfig,
    setDrumPadConfig,
    airDrumConfig,
    setAirDrumConfig,
    synthParams,
    presetId,
    applyPreset,
    setSynthParams,
    drumLevels,
    setDrumLevel,
    masterVolume,
    setMasterVolume,
    hapticsEnabled,
    setHapticsEnabled,
    hapticIntensity,
    setHapticIntensity,
    hapticPatterns,
    previewHaptic,
    midiPorts,
    midiPortId,
    enableMidi,
    selectMidiPort,
    listenSupported,
    listenActive,
    listenState,
    micDevices,
    micDeviceId,
    micEchoCancellation,
    setMicEchoCancellation,
    startListening,
    stopListening,
    connect,
    panic,
    auditionDrum,
  };
}
