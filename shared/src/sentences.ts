import type { CityId } from './types.js';

/**
 * Curated multi-tier sentence bank by city difficulty (tiers 1..7).
 * Used directly offline and as instant reliable fallback for OpenRouter generation.
 */
export const CURATED_SENTENCES: Record<CityId, string[]> = {
  miami: [
    'The sun drops low over the coastal highway as engines roar off the line.',
    'Keep your hands steady on the wheel and hit every apex cleanly.',
    'Warm ocean air rushes past the front wing down the long straight.',
    'Smooth typing builds speed and unlocks your nitro boost meter.',
    'Palm trees blur along the track while you chase the leader.',
    'Focus on rhythm first and pure pace will follow naturally.',
    'Clean shifts through every corner keep your momentum alive.',
    'The checkered flag waits at the end of Biscayne Boulevard.',
    'Stay calm under pressure and never let a single mistake slow you down.',
    'Grip the tarmac and launch forward with every accurate keystroke.',
    'Lights go out and six sleek racers surge toward turn one.',
    'Hold your line down the waterfront straight to defend first place.',
    'Fast fingers and sharp eyes turn simple words into pure horsepower.',
    'Every clean sentence pushes your car closer to the podium.'
  ],
  monaco: [
    'Precision counts through the tight harbor chicane where barriers wait inches away.',
    'Brake late into the hairpin, clip the painted kerb, and power out cleanly.',
    'Yachts bob gently in the marina while carbon chassis scream between stone walls.',
    'A single missed character costs valuable momentum out of the slow tunnel exit.',
    'Thread the needle past the swimming pool complex at full throttle.',
    'Championship contenders respect the narrow streets of Monte Carlo.',
    'Balance aggression with control as you climb toward Casino Square.',
    'Track temperature shifts quickly beneath the Mediterranean afternoon glare.',
    'Smooth inputs keep the rear tyres planted over bumpy street tarmac.',
    'Stay locked in through the final sector to steal the fastest lap.',
    'Every fraction of a second gained under braking echoes across the harbor.',
    'Draft closely down the pit straight before diving inside at Sainte Devote.'
  ],
  singapore: [
    'Floodlights illuminate every carbon fiber contour across the humid Marina Bay circuit.',
    'Night racing demands razor-sharp concentration, steady breathing, and fearless pace.',
    'Sparks fly beneath the floor plank as cars skim over bright street kerbs.',
    'Maintain a relentless streak to charge the turbo system before the long bridge.',
    'Neon reflections shimmer on the visor while rival drivers hunt your slipstream.',
    'Heat radiates from the cockpit, testing endurance through twenty-three demanding turns.',
    'Time your boost activation right after the final chicane onto the pit straight.',
    'Clean keystrokes cut through the midnight air like a finely tuned gearbox.',
    'Even the slightest hesitation invites a late-braking dive down the inside.',
    'Under three thousand trackside lamps, only accuracy separates victory from defeat.',
    'Push the aerodynamic envelope while keeping all four tyres inside track limits.',
    'Every rhythmic burst of typing sends telemetry needles climbing toward redline.'
  ],
  tokyo: [
    'Rain droplets streak across the cockpit canopy under Tokyo neon expressway towers.',
    'Wet asphalt punishes sloppy throttle control; smooth precision delivers unbeatable traction.',
    'High-speed sweepers wind between glowing billboards and steel suspension bridges.',
    'Telemetry readings spike: 18,000 RPM, zero wheelspin, and full kinetic energy recovery.',
    'Navigate multi-clause technical rhythms without breaking your unbroken combo chain.',
    'Tokyo midnight racers thrive on split-second reflexes and ice-cold composure.',
    'Laser-etched brake rotors glow crimson red before plunging into the elevated hairpin.',
    'Stay alert for sudden elevation drops and slick painted lane markings ahead.',
    'Maximum downforce keeps the chassis glued through rapid left-right transitions.',
    'Harness twin-stage turbo boost as the skyline opens onto the main straightaway.',
    'Every precise stroke counters hydroplaning and keeps your racing line intact.',
    'Out-type the competition across the neon-drenched Shuto Expressway sector.'
  ],
  london: [
    'Thick river mist coils over the Thames embankment as floodlights pierce the evening haze.',
    'Adapting to shifting grip levels requires disciplined cadence and zero panic.',
    'Sweeping historic boulevards reward drivers who carry speed without scrubbing tyres.',
    'Precision-engineered suspension absorbs cobbles, crests, and high-kerb apexes effortlessly.',
    'Analyze the gap ahead: three tenths per sector, two corners left, and full boost ready.',
    'Cold air dense with oxygen feeds extra combustion power into every cylinder.',
    'Avoid locking the front axle under heavy braking into the riverside chicane.',
    'Consistent accuracy outperforms reckless bursts whenever visibility drops sharply.',
    'Cross-winds along the bridge demand constant micro-corrections on the steering rack.',
    'Compose complex phrases cleanly while rival slipstreams close in behind your rear wing.',
    'Victory in London belongs to typists who stay clinical through every unpredictable turn.',
    'Deliver a flawless closing sector under the glowing clocktower silhouette.'
  ],
  saopaulo: [
    'Thunderheads gather above Interlagos, threatening sudden downpours on lap thirty-two.',
    'Climb steeply up the final hill at 290 km/h while defending the inside racing line!',
    'Aggressive elevation changes compress the chassis through Senna S, demanding pure nerve.',
    'Check your split delta: +0.42s gained in sector 2 through clean, uninterrupted cadence.',
    'Counter-clockwise G-forces test neck strength, focus, and unyielding finger endurance.',
    'Slipstream strategies unfold along Reta Oposta - wait for the exact moment to strike.',
    'Storm-cooled tarmac hides unpredictable puddles near the apex of Pinheirinho.',
    'Never lift mid-corner; trust your aerodynamic balance and type straight through the apex.',
    'Turbo pressure peaks at 4.2 bar as you slingshot past two opponents into turn four!',
    'Every comma, hyphen, and number tests whether your rhythm holds under pressure.',
    'Track evolution favors fearless qualifiers who commit early to the dry racing groove.',
    'Hold nothing back up Subida dos Boxes toward the roaring Sao Paulo grandstands.'
  ],
  india: [
    'Golden twilight dust swirls across Buddh International Circuit - welcome to the Grandmaster finale!',
    'Sweeping 1.2-kilometer backstraights demand 110+ WPM precision, iron nerves, and tactical nitro.',
    'Execute seamless multi-apex sequences through turns 10-11 where lateral G-loads peak at 4.8G.',
    'Telemetry alert: battery at 98%, tyre temps optimal (96C), final lap battle engaged!',
    "Against the world's sharpest competitors, even 95% accuracy leaves precious tenths on the table.",
    'Brake at the 75-meter board; trail-brake smoothly past the saffron-and-green apex kerbing.',
    'Complex punctuation, numbers, and rapid cadence shifts separate true champions from challengers.',
    'Squeeze every millisecond from your upgraded powertrain as the twilight horizon burns crimson.',
    'One unbroken 60-character streak triggers maximum overdrive down the roaring main grandstand.',
    'Hold steady through blinding sunset glare, execute every symbol cleanly, and claim the crown!',
    'Precision engineering meets relentless typing mastery - zero shortcuts, zero compromises, pure speed.',
    'Cross the finish line in blaze-orange glory as fireworks erupt over the Grand Prix circuit!'
  ]
};

export function generateSentenceSequence(
  cityId: CityId,
  count = 16,
  customPool?: string[]
): string[] {
  const basePool = customPool && customPool.length >= 6 ? customPool : CURATED_SENTENCES[cityId] ?? CURATED_SENTENCES.miami;
  const result: string[] = [];
  let bag: string[] = [];

  while (result.length < count) {
    if (bag.length === 0) {
      bag = [...basePool];
      // Fisher-Yates shuffle
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      // Avoid immediate repeat across bag boundaries
      if (result.length > 0 && bag.length > 1 && bag[bag.length - 1] === result[result.length - 1]) {
        [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
    }
    const next = bag.pop();
    if (next) result.push(next);
  }

  return result;
}
