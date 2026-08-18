import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { JoyConHub, isWebHidSupported } from '../lib/joycon/connection';
import type { ConnectedController } from '../lib/joycon/connection';
import { DEFAULT_MAPPING, MappingEngine } from '../lib/mapping/engine';
import type { MappingConfig, NoteEvent } from '../lib/mapping/engine';
import { DEFAULT_SYNTH_PARAMS, PolySynth, PRESETS } from '../lib/audio/synth';
import type { SynthParams } from '../lib/audio/synth';
import { MidiOutput } from '../lib/midi/output';
import type { MidiPortInfo } from '../lib/midi/output';
import { MidiSink } from '../lib/midi/sink';
import type { ControllerSnapshot } from '../types';

/** UI refresh rate for the live input monitor, independent of the audio path. */
const MONITOR_FPS = 30;

export interface UseInstrumentResult {
  webHidSupported: boolean;
  midiSupported: boolean;
  controllers: ConnectedController[];
  snapshots: Record<number, ControllerSnapshot>;
  lastNote: NoteEvent | null;
  audioReady: boolean;
  error: string | null;
  mapping: MappingConfig;
  synthParams: SynthParams;
  presetId: string;
  midiPorts: MidiPortInfo[];
  midiPortId: string | null;
  synthEnabled: boolean;
  connect: () => Promise<void>;
  setMapping: (update: Partial<MappingConfig>) => void;
  applyPreset: (presetId: string) => void;
  setSynthParams: (update: Partial<SynthParams>) => void;
  setSynthEnabled: (enabled: boolean) => void;
  enableMidi: () => Promise<void>;
  selectMidiPort: (id: string | null) => void;
  panic: () => void;
}

export function useInstrument(): UseInstrumentResult {
  const webHidSupported = useMemo(() => isWebHidSupported(), []);
  const midiSupported = useMemo(() => MidiOutput.isSupported(), []);

  const hubRef = useRef<JoyConHub | null>(null);
  const engineRef = useRef<MappingEngine | null>(null);
  const synthRef = useRef<PolySynth | null>(null);
  const midiOutRef = useRef<MidiOutput | null>(null);
  const midiSinkRef = useRef<MidiSink | null>(null);

  const [controllers, setControllers] = useState<ConnectedController[]>([]);
  const [snapshots, setSnapshots] = useState<Record<number, ControllerSnapshot>>({});
  const [lastNote, setLastNote] = useState<NoteEvent | null>(null);
  const [audioReady, setAudioReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapping, setMappingState] = useState<MappingConfig>(DEFAULT_MAPPING);
  const [synthParams, setSynthParamsState] = useState<SynthParams>(DEFAULT_SYNTH_PARAMS);
  const [presetId, setPresetId] = useState('pluck');
  const [midiPorts, setMidiPorts] = useState<MidiPortInfo[]>([]);
  const [midiPortId, setMidiPortId] = useState<string | null>(null);
  const [synthEnabled, setSynthEnabledState] = useState(true);

  // Packets arrive at ~60Hz per controller. They reach the audio path
  // synchronously, but the UI only samples them on a timer so React re-renders
  // never sit between a button press and its note.
  const pendingRef = useRef<Record<number, ControllerSnapshot>>({});
  const dirtyRef = useRef(false);

  if (engineRef.current === null) engineRef.current = new MappingEngine();
  if (hubRef.current === null) hubRef.current = new JoyConHub();

  /** Rebuild the sink list whenever an output is toggled. */
  const refreshSinks = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const sinks = [];
    if (synthEnabled && synthRef.current) sinks.push(synthRef.current);
    if (midiSinkRef.current && midiOutRef.current?.selectedPortId) sinks.push(midiSinkRef.current);
    engine.setSinks(sinks);
  }, [synthEnabled]);

  useEffect(() => {
    const hub = hubRef.current;
    const engine = engineRef.current;
    if (!hub || !engine) return;

    hub.onControllersChanged = setControllers;
    hub.onError = setError;
    hub.onPacket = (snapshot) => {
      engine.process(snapshot);
      pendingRef.current[snapshot.id] = snapshot;
      dirtyRef.current = true;
    };

    engine.onNote = (event) => {
      setLastNote(event);
      if (engine.getConfig().rumble) hub.pulse(event.controllerId);
    };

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
    };
  }, [webHidSupported]);

  useEffect(() => {
    engineRef.current?.setConfig(mapping);
    midiOutRef.current?.setBendRange(mapping.bendRange);
  }, [mapping]);

  useEffect(() => {
    synthRef.current?.setParams(synthParams);
  }, [synthParams]);

  useEffect(() => {
    refreshSinks();
  }, [refreshSinks]);

  const connect = useCallback(async () => {
    setError(null);
    // The audio context must be created inside the click handler, otherwise
    // the browser starts it suspended and the first notes are silent.
    if (!synthRef.current) {
      synthRef.current = new PolySynth();
      synthRef.current.setParams(synthParams);
    }
    await synthRef.current.resume();
    setAudioReady(true);
    refreshSinks();

    const hub = hubRef.current;
    if (!hub) return;
    await hub.requestDevice();
  }, [refreshSinks, synthParams]);

  const setMapping = useCallback((update: Partial<MappingConfig>) => {
    setMappingState((prev) => ({ ...prev, ...update }));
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

  const setSynthEnabled = useCallback((enabled: boolean) => {
    setSynthEnabledState(enabled);
    if (!enabled) synthRef.current?.allNotesOff();
  }, []);

  const enableMidi = useCallback(async () => {
    if (!MidiOutput.isSupported()) {
      setError('Web MIDI is not available in this browser.');
      return;
    }
    try {
      if (!midiOutRef.current) {
        midiOutRef.current = new MidiOutput(mapping.bendRange);
        midiSinkRef.current = new MidiSink(midiOutRef.current);
      }
      const ports = await midiOutRef.current.init();
      setMidiPorts(ports);
      if (ports.length === 0) {
        setError('No MIDI outputs found. Create a virtual MIDI port (IAC on macOS, loopMIDI on Windows) and retry.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [mapping.bendRange]);

  const selectMidiPort = useCallback(
    (id: string | null) => {
      midiOutRef.current?.selectPort(id);
      setMidiPortId(id);
      refreshSinks();
    },
    [refreshSinks],
  );

  const panic = useCallback(() => {
    synthRef.current?.allNotesOff();
    midiSinkRef.current?.allNotesOff();
    engineRef.current?.reset();
  }, []);

  return {
    webHidSupported,
    midiSupported,
    controllers,
    snapshots,
    lastNote,
    audioReady,
    error,
    mapping,
    synthParams,
    presetId,
    midiPorts,
    midiPortId,
    synthEnabled,
    connect,
    setMapping,
    applyPreset,
    setSynthParams,
    setSynthEnabled,
    enableMidi,
    selectMidiPort,
    panic,
  };
}
