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
    <main className="mx-auto flex w-full max-w-[1344px] flex-col gap-4 p-6">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-[32px] font-bold leading-none text-bronze">
          archetype
        </h1>
        <div className="flex items-center gap-3">
          <span id="deck-label" className="text-ink">
            Your deck
          </span>
          <LeverToggle labelId="deck-label" />
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Big Five" active className="lg:col-span-2">
          <div className="flex flex-wrap justify-around gap-x-4 gap-y-6">
            {BIG_FIVE_TRAITS.map((trait) => (
              <Tube key={trait} label={trait} />
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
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
            <div
              role="group"
              aria-labelledby="other-results-label"
              className="ml-auto flex items-center gap-3"
            >
              <span id="other-results-label" className="text-ink">
                Other results
              </span>
              <button type="button" className="btn">
                Add
              </button>
            </div>
          </div>
        </Panel>

        <Panel title="Colour pie" active>
          <div className="flex flex-col items-center gap-3">
            <ColourDial displaySize={170} />
            <button type="button" className="btn">
              Start
            </button>
          </div>
        </Panel>

        <Panel title="Readings" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {DERIVED_SYSTEMS.map((system) => (
              <Gauge key={system.id} name={system.name} />
            ))}
          </div>
        </Panel>

        <Panel title="Spirit picks">
          <div className="flex flex-wrap justify-around gap-4">
            {SPIRIT_PICKS.map((pick) => (
              <Porthole key={pick} label={pick} />
            ))}
          </div>
        </Panel>

        <Panel title="Six defining traits" className="lg:col-span-3">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex flex-wrap gap-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Bulb key={i} />
              ))}
            </div>
            <div className="flex h-9 min-w-[220px] flex-1 items-center rounded-[10px] border-2 border-dashed border-bronze-edge bg-well px-4">
              <h3 className="text-[16px] leading-none text-ink">Characters</h3>
            </div>
          </div>
        </Panel>
      </div>
    </main>
  );
}
