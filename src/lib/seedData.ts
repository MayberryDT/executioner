import { supabase } from "@/integrations/supabase/client";
import { addDays, subDays, startOfDay, format } from "date-fns";

export async function generateSeedData(userId: string) {
    if (!userId) throw new Error("No user ID provided");

    const today = startOfDay(new Date());

    // 1. Create Buckets
    const buckets = [
        { user_id: userId, name: "Core Product", sort_order: 1, is_default: true },
        { user_id: userId, name: "Revenue & Customers", sort_order: 2, is_default: false },
        { user_id: userId, name: "Infrastructure & Reliability", sort_order: 3, is_default: false },
        { user_id: userId, name: "Personal Operations", sort_order: 4, is_default: false },
        { user_id: userId, name: "Direction & Meaning", sort_order: 5, is_default: false },
    ];

    const { data: createdBuckets, error: bucketError } = await supabase
        .from("buckets")
        .insert(buckets)
        .select();

    if (bucketError) throw bucketError;

    // 2. Create Playbooks
    const playbooks = [
        {
            user_id: userId,
            title: "Current Reality After the Incident",
            content: "Something major happened recently that permanently shifted priorities and emotional baseline. Productivity will be uneven. Focus will drift. The system should not assume normal operating conditions. When interpreting brain dumps, the system should expect grief-driven noise, guilt-driven urgency, and distorted time perception. The goal is not maximal output but stabilizing forward motion without collapse. Outcomes should bias toward grounding actions and core system integrity.",
            scope: "global",
            is_active: true,
        },
        {
            user_id: userId,
            title: "Bias Toward Stabilization Over Expansion",
            content: "Right now the business does not need bold expansion, ambitious pivots, or speculative bets. It needs stability. When there is ambiguity, the system should favor outcomes that preserve revenue, reduce failure risk, and simplify operations. Big visionary outcomes should be decomposed aggressively or deferred unless they directly address existential risk.",
            scope: "global",
            is_active: true,
        },
        {
            user_id: userId,
            title: "Product Is the Only Truth",
            content: "Marketing, narratives, and promises do not matter if the product is unreliable. The product must behave correctly even when attention is fragmented. Brain dumps mentioning frustration, embarrassment, or fear related to product quality should generate concrete outcomes that improve correctness, reduce edge cases, or increase confidence in core flows. Shipping fewer things that work is preferable to shipping more things that impress.",
            scope: "bucket_specific",
            bucket: "Core Product",
            is_active: true,
        },
        {
            user_id: userId,
            title: "Avoid Rewrites as Emotional Escape",
            content: "After emotional shock, there is a temptation to rewrite systems as a form of control or catharsis. Large refactors or “clean slate” thinking should be treated with skepticism. The system should prefer incremental improvements unless a rewrite is strictly necessary to fix a real, observed failure.",
            scope: "bucket_specific",
            bucket: "Core Product",
            is_active: true,
        },
        {
            user_id: userId,
            title: "Customers Are Not the Enemy",
            content: "Customer complaints or churn during this period should not be interpreted as personal failure. Brain dumps that include resentment, avoidance, or shame around customers should still generate practical outcomes like responding, clarifying expectations, or fixing specific issues. Avoidance increases damage. Small, direct actions are preferred over silence.",
            scope: "bucket_specific",
            bucket: "Revenue & Customers",
            is_active: true,
        },
        {
            user_id: userId,
            title: "Reliability Buys Emotional Safety",
            content: "System outages, flaky deployments, and manual processes increase emotional load. When the brain dump references dread, fear of breaking things, or reluctance to deploy, the system should strongly favor outcomes that increase reliability, monitoring, backups, or automation. These outcomes may not feel urgent but reduce future stress.",
            scope: "bucket_specific",
            bucket: "Infrastructure & Reliability",
            is_active: true,
        },
        {
            user_id: userId,
            title: "Energy Is a Constraint, Not a Moral Failing",
            content: "Sleep, nutrition, and basic routines are treated as constraints, not self-improvement projects. Brain dumps that mention exhaustion, numbness, or erratic habits should result in small stabilizing outcomes, not ambitious lifestyle overhauls. The system should avoid turning recovery into another source of pressure.",
            scope: "bucket_specific",
            bucket: "Personal Operations",
            is_active: true,
        },
        {
            user_id: userId,
            title: "Direction Is Allowed to Be Blurry",
            content: "After a traumatic event, long-term vision may feel hollow or forced. The system should not require clarity where none exists. Brain dumps that question purpose, motivation, or meaning should only generate outcomes if there is a clear action that reduces confusion. Otherwise, these thoughts can be acknowledged without scheduling.",
            scope: "bucket_specific",
            bucket: "Direction & Meaning",
            is_active: true,
        },
    ];

    const { error: playbookError } = await supabase
        .from("playbooks")
        .insert(playbooks);

    if (playbookError) throw playbookError;

    // 3. Create Outcomes
    const outcomes = [
        // Executed (Past)
        {
            user_id: userId,
            title: "Setup initial project repo",
            size: "M",
            date: format(subDays(today, 2), "yyyy-MM-dd"),
            status: "executed",
            executed_at: new Date().toISOString(), // Mock execution time
            bucket: "Core Product",
        },
        {
            user_id: userId,
            title: "Email advisor",
            size: "S",
            date: format(subDays(today, 1), "yyyy-MM-dd"),
            status: "executed",
            executed_at: new Date().toISOString(),
            bucket: "Revenue & Customers",
        },
        {
            user_id: userId,
            title: "Gym session",
            size: "M",
            date: format(subDays(today, 1), "yyyy-MM-dd"),
            status: "executed",
            executed_at: new Date().toISOString(),
            bucket: "Personal Operations",
        },

        // Abandoned (Past)
        {
            user_id: userId,
            title: "Research obscure framework",
            size: "L",
            date: format(subDays(today, 3), "yyyy-MM-dd"),
            status: "abandoned",
            kill_reason: "Not efficient use of time",
            bucket: "Direction & Meaning",
        },
        {
            user_id: userId,
            title: "Clean garage",
            size: "XL",
            date: format(subDays(today, 2), "yyyy-MM-dd"),
            status: "abandoned",
            kill_reason: "De-prioritized",
            bucket: "Personal Operations",
        },

        // Scheduled (Today)
        {
            user_id: userId,
            title: "Implement seed data function",
            size: "M",
            date: format(today, "yyyy-MM-dd"),
            status: "active",
            bucket: "Core Product",
        },
        {
            user_id: userId,
            title: "Read technical docs",
            size: "S",
            date: format(today, "yyyy-MM-dd"),
            status: "active",
            bucket: "Direction & Meaning",
        },
        {
            user_id: userId,
            title: "Pay server bills",
            size: "XS",
            date: format(today, "yyyy-MM-dd"),
            status: "active",
            bucket: "Infrastructure & Reliability",
        },

        // Scheduled (Tomorrow)
        {
            user_id: userId,
            title: "Draft feature proposal",
            size: "L",
            date: format(addDays(today, 1), "yyyy-MM-dd"),
            status: "active",
            bucket: "Core Product",
        },
        {
            user_id: userId,
            title: "Team sync meeting",
            size: "S",
            date: format(addDays(today, 1), "yyyy-MM-dd"),
            status: "active",
            bucket: "Revenue & Customers",
        },
        {
            user_id: userId,
            title: "Review analytics",
            size: "M",
            date: format(addDays(today, 2), "yyyy-MM-dd"),
            status: "active",
            bucket: "Core Product",
        },
    ];

    const { error: outcomeError } = await supabase
        .from("outcomes")
        .insert(outcomes);

    if (outcomeError) throw outcomeError;

    return { success: true };
}

