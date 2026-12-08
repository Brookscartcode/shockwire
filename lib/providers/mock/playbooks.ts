import type { Playbook } from "@/lib/types";

/** Draft "Playbook in 30 seconds" cards. Full playbooks need human approval in admin (Phase 2+). */
export const playbooks: Playbook[] = [
  {
    slug: "oil-supply-shocks",
    title: "Oil supply shocks",
    bullets: [
      "Crude and tanker stocks usually move first; airlines and cruise lines move the other way.",
      "Refiners can go either way: higher product prices help, higher crude costs hurt.",
      "Spikes often fade within weeks if spare capacity or reserves cover the gap.",
    ],
    caveat: "Each disruption is different. Duration matters more than the headline.",
  },
  {
    slug: "rate-decisions",
    title: "Rate decisions",
    bullets: [
      "Markets react to the surprise versus expectations, not the decision itself.",
      "Fewer expected cuts tend to lift the dollar and yields and weigh on small caps and real estate.",
      "Banks can benefit from higher rates until funding costs catch up.",
    ],
    caveat: "Guidance and projections often move markets more than the rate change.",
  },
  {
    slug: "shipping-chokepoints",
    title: "Shipping chokepoints",
    bullets: [
      "Diversions add days to voyages, which removes effective capacity.",
      "Freight rates and carrier stocks rise; importers and retailers face higher costs.",
      "Insurance premiums for the route often move before freight rates.",
    ],
    caveat: "New ship deliveries can soften the effect over months.",
  },
  {
    slug: "tariffs-and-trade-wars",
    title: "Tariffs and trade wars",
    bullets: [
      "Protected domestic producers often rise on the announcement.",
      "Companies that import inputs or sell into the targeted country tend to fall.",
      "Pauses and exemptions can reverse much of the first move.",
    ],
    caveat: "Retaliation can hit unrelated sectors weeks later.",
  },
  {
    slug: "wars-and-defense-stocks",
    title: "Conflicts and defense stocks",
    bullets: [
      "Defense contractors often rise on escalation, but budgets drive their earnings over years.",
      "Energy and grain can move sharply when supply routes are near the conflict.",
      "Broad indexes usually recover from geopolitical shocks faster than people expect.",
    ],
    caveat: "These are market patterns, not judgments about the conflict. Human costs are real and lasting.",
  },
];
