import { Panel } from "@/components/Panel";
import {
  Bulb,
  ColourDial,
  Gauge,
  LeverToggle,
  Porthole,
  Tube,
} from "@/components/instruments";
import { DERIVED_SYSTEMS } from "@/lib/systems";

const BIG_FIVE_TRAITS = [
  "Openness",
  "Conscientiousness",
  "Extraversion",
  "Agreeableness",
  "Neuroticism",
];

const SPIRIT_PICKS = ["Animal", "Dog", "Creature"];

export default function Dashboard() {
  return (
    <main className="mx-auto flex w-full max-w-[1344px] flex-col gap-6 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-6">
        <h1 className="font-display text-[44px] font-bold leading-none text-bronze">
          archetype
        </h1>
        <div className="flex items-center gap-4">
          <span id="deck-label" className="text-ink">
            Your deck
          </span>
          <LeverToggle labelId="deck-label" />
        </div>
      </header>

      <div className="flex flex-wrap gap-6">
        <Panel title="Big Five" active className="flex-[2_1_620px]">
          <div className="flex flex-wrap justify-around gap-x-4 gap-y-8">
            {BIG_FIVE_TRAITS.map((trait) => (
              <Tube key={trait} label={trait} />
            ))}
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <a
              className="btn"
              href="https://bigfive-test.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              Take the test
            </a>
            <button type="button" className="btn">
              Upload a result
            </button>
            <button type="button" className="btn">
              Type it in
            </button>
          </div>

          <div className="well mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[10px] px-5 py-4">
            <h3 className="text-[22px] text-ink">Other results</h3>
            <button type="button" className="btn">
              Add
            </button>
          </div>
        </Panel>

        <Panel
          title="Colour pie"
          active
          className="flex flex-[1_1_320px] flex-col"
        >
          <div className="flex flex-1 flex-col items-center justify-center gap-8">
            <ColourDial />
            <button type="button" className="btn">
              Start
            </button>
          </div>
        </Panel>
      </div>

      <Panel title="Readings">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-8">
          {DERIVED_SYSTEMS.map((system) => (
            <Gauge key={system.id} name={system.name} />
          ))}
        </div>
      </Panel>

      <div className="flex flex-wrap gap-6">
        <Panel title="Spirit picks" className="flex-[1_1_420px]">
          <div className="flex flex-wrap justify-around gap-6">
            {SPIRIT_PICKS.map((pick) => (
              <Porthole key={pick} label={pick} />
            ))}
          </div>
        </Panel>

        <Panel title="Six defining traits" className="flex-[1_1_520px]">
          <div className="flex flex-wrap justify-between gap-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Bulb key={i} />
            ))}
          </div>
          <div className="mt-8 rounded-[10px] border-2 border-dashed border-bronze-edge bg-well px-5 py-5">
            <h3 className="text-[22px] text-ink">Characters</h3>
          </div>
        </Panel>
      </div>
    </main>
  );
}
