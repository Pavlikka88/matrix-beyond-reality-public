"use strict";
// Closed, local research program. A notebook consists only of prior receipts.
const questions = {
    patch: "Which neighborhood counts protect a live site against damage?",
    repair: "Does the number of failed repairs vary with the local setting?",
    pulse: "Does earlier stimulation change damage at fixed final input?",
    triplet: "Does the parity of three readings depend on the preparation?"
};
const limits = {
    patch: "A finite parameter grid can miss an intermediate rate.",
    repair: "Equal responses leave their cause unresolved.",
    pulse: "A history response can have several equivalent implementations.",
    triplet: "Parity alone cannot establish geometry or a quantum mechanism."
};
const range = n => Array.from({length: n}, (_, i) => i);
const sum = a => a.reduce((x, y) => x + y, 0);
const log = x => Math.log(Math.max(x, 1e-12));
const entropy = p => -(p * log(p) + (1 - p) * log(1 - p)) / Math.LN2;
const bestIndex = values => values.indexOf(Math.max(...values));
const lse = scores => {
    const m = Math.max(...scores);
    return m + log(sum(scores.map(v => Math.exp(v - m))));
};
const weighted = (ps, weights) => sum(ps.map((p, i) => p * weights[i]));
const compact = x => Number(x.toFixed(10));

function library(field) {
    const models = [];
    function add(name, predict, parameters = {}) {
        models.push({name, p: range(8).map(predict), parameters});
    }
    if (field === "patch") {
        add("protected", () => 0);
        for (const n of [3, 5, 7]) for (const j of range(13)) {
            const rate = (12 + j * 7) / 100;
            add("threshold-" + n + "-" + j,
                x => x + 1 < n ? 0 : rate * (8 - x) / 9, {count:n, rate});
        }
    } else if (field === "repair") {
        add("no-failures", () => 0);
        add("constant", () => 1/4);
        add("increasing", x => (1 + x)/12);
        add("decreasing", x => (8 - x)/12);
    } else if (field === "pulse") {
        add("instant", x => (0.08 + 0.4 * (x & 1)) * 8/9);
        const linear = x => 0.08 + 0.4 * (x & 1) + 0.2 * ((x >> 1) & 1) + 0.1 * (x >> 2);
        add("linear-history", x => linear(x) * 8/9);
        add("interacting-history", x => (linear(x) + ((x & 5) === 5 ? 0.16 : 0)) * 8/9);
    } else if (field === "triplet") {
        add("fair", () => 0.5);
        for (let m = 1; m < 8; ++m) {
            add("mask-" + m, x => {
                const b = x & m;
                return ((b ^ (b >> 1) ^ (b >> 2)) & 1) ? 0.85 : 0.15;
            });
        }
    }
    return models;
}

// Marginal likelihood for a flexible model with independent Jeffreys priors.
// The omitted binomial coefficients cancel against the symbolic family.
function learn(field, data, policy, imported) {
    const models = library(field);
    const exact = field === "repair";
    const scores = models.map(() => 0);
    const visits = range(8).map(() => 0);
    const cells = range(8).map(() => [0.5, 0.5]);
    let empirical = 0;
    for (const {setting:x, count:y, trials:n} of data) {
        ++visits[x];
        for (const i of range(models.length)) {
            const p = models[i].p[x];
            scores[i] += exact ? (Math.round(p*n) === y ? 0 : -1000)
                               : y * log(p) + (n-y) * log(1-p);
        }
        const ab = cells[x];
        for (let i = 0; i < n; ++i) {
            const j = i < y ? 0 : 1;
            empirical += log(ab[j] / (ab[0] + ab[1]));
            ++ab[j];
        }
    }
    const norm = lse(scores);
    const w = scores.map(s => Math.exp(s - norm));
    const mixture = norm - log(scores.length);
    // Prior odds 1:9 for the learned response surface against symbolic laws.
    const flexible = policy === "hybrid" && !exact;
    const alpha = flexible ? 1 / (1 + 9 * Math.exp(mixture - empirical)) : 0;
    const model = models[bestIndex(w)];
    const logBF = lse(scores.slice(1)) - log(scores.length - 1) - scores[0];
    const estimates = range(8).map(x => {
        const ps = models.map(m => m.p[x]);
        const [a,b] = cells[x], mean = a/(a+b);
        const prediction = (1-alpha) * weighted(ps,w) + alpha * mean;
        const variance = (1-alpha) * weighted(ps.map(p => (p-prediction)**2), w) +
            alpha * ((mean-prediction)**2 + mean * (1-mean) / (a+b+1));
        // One-bit information proxy for stochastic trials. Exact counts partition models.
        let info = entropy(prediction) - (1-alpha) * weighted(ps.map(entropy),w)
                   - alpha * entropy(mean) + alpha/(2*(a+b+1)*Math.LN2);
        if (exact) {
            const groups = {};
            ps.forEach((p, i) => { groups[p] = (groups[p] || 0) + w[i]; });
            info = -sum(Object.values(groups).map(p => p * log(p))) / Math.LN2;
        }
        return {p: compact(prediction), sd: compact(Math.sqrt(variance)), info: Math.max(0,info)};
    });
    const forecasts = estimates.map(e => e.p);
    const verdict = !data.length ? "unmeasured" : alpha > 0.5 ? "outside-library" :
        logBF >= Math.log(10) ? "reject-null" : logBF <= -Math.log(10) ? "retain-null" : "inconclusive";
    // Claim a calibrated signature only when its predictive law is distinctive.
    // There is no origin field in the instrument contract.
    const distinctive = ["increasing", "decreasing", "interacting-history"].includes(model.name);
    const unresolved = bestIndex(estimates.map(e => e.sd));
    const finding = {
        question: questions[field], null: models[0].name, leading: model.name,
        parameters: model.parameters, predictions: forecasts, sd: estimates.map(e => e.sd),
        symbolic_log_bf: compact(logBF), symbolic_confidence: compact(Math.max(...w)),
        empirical_weight: compact(alpha), decision: verdict,
        attribution: distinctive && verdict === "reject-null" && Math.max(...w) >= 0.9 ?
                     model.name : "abstain",
        limitation: limits[field], experiments: data.length,
        next: "Does a fresh batch at setting " + unresolved + " reproduce the predicted " +
              (100 * forecasts[unresolved]).toFixed(1) + "% response?"
    };
    if (imported) {
        const delta = forecasts.map((p,x) => Math.abs(p-imported[x]));
        finding.peer_check = {max_gap: compact(Math.max(...delta)), setting: bestIndex(delta),
            criticism: Math.max(...delta) > 0.1 ? "Replicate the discrepant prediction." :
                                                   "Agreement alone cannot identify a cause."};
    }
    return {models, visits, estimates, finding, weights:w};
}

function challenge(field, x, models, weights, data) {
    const lead = models[bestIndex(weights)];
    const rival = models[bestIndex(models.map((m,i) =>
        m === lead ? -1 : weights[i] * Math.abs(m.p[x] - lead.p[x])))];
    const previous = data.filter(r => r.setting === x);
    const prior = previous.length ? sum(previous.map(d => d.count)) /
                                    sum(previous.map(d => d.trials)) : null;
    const contrast = Math.abs(rival.p[x] - lead.p[x]);
    let question;
    if (prior !== null) {
        question = "Does the " + field + " response at " + x + " repeat the observed " +
                   (100 * prior).toFixed(1) + "% rate?";
    } else if (contrast > 1e-10) {
        question = "At " + field + " setting " + x + ", is the response closer to " +
            (100 * lead.p[x]).toFixed(1) + "% or " + (100 * rival.p[x]).toFixed(1) + "%?";
    } else {
        question = "What baseline rate is observed at " + field + " setting " + x + "?";
    }
    return {question, lead:lead.name, rival:rival.name, lead_p:compact(lead.p[x]),
            rival_p:compact(rival.p[x]), prior_rate:prior === null ? null : compact(prior)};
}

function think(input) {
    const {view, policy, history, peer} = JSON.parse(input);
    const findings = {};
    let choice = null;
    const draw = parseInt(view.ticket.slice(0,8),16) / 4294967296;
    for (const [field, left] of Object.entries(view.slots)) {
        const data = history.filter(r => r.instrument === field);
        const imported = peer && peer[field];
        const {models, visits, estimates, finding, weights} = learn(field,data,policy,imported);
        findings[field] = finding;
        if (!left) continue;
        // First obtain a reference. Reserve the last slot for independent replication.
        const replicate = left === 1;
        const reference = data.length === 0;
        let allowed = view.settings;
        if (policy === "passive" || reference) allowed = [0];
        else if (replicate) allowed = allowed.filter(x => visits[x] > 0);
        if (policy === "random") allowed = [allowed[Math.floor(draw * allowed.length)]];
        for (const x of allowed) {
            const {info, p, sd} = estimates[x];
            const novelty = 1 / (1 + visits[x]);
            const gap = imported ? Math.abs(imported[x]-p) : 0;
            const surprise = replicate ? Math.max(...data.filter(r => r.setting===x)
                .map(r => Math.abs(r.predicted - r.count / r.trials))) : 0;
            const bonus = policy === "hybrid" ? sd + gap + surprise : 0;
            const utility = (info + bonus + 0.03*novelty + 0.1/(1+data.length)) / view.tick_cost;
            // A local, visible tie-break avoids resorting to host time or a global PRNG.
            const tie = (x + view.local_count + data.length) % 8;
            if (choice && (choice.score > utility || (choice.score === utility && tie >= choice.tie))) continue;
            const request = {version:1, ticket:view.ticket, tick:view.tick, instrument:field, setting:x};
            const protocol = {
                question: finding.question, contrast:challenge(field,x,models,weights,data),
                null: finding.null, alternatives: models.slice(1).map(m => m.name),
                control: 0, trials: view.batch, expected: p, null_expected: compact(models[0].p[x]),
                sd, information_bits: compact(info), utility: compact(utility),
                purpose: reference ? "control" : replicate ? "replication" : "probe",
                falsifier: "Reject the null at symbolic log BF >= ln(10) unless empirical weight exceeds 1/2.",
                stop: "One batch, then reassess. Stop at zero slots or owner stop.",
                remaining_slots: left
            };
            choice = {score:utility, tie, request, protocol};
        }
    }
    return JSON.stringify({findings, proposal: choice && {request:choice.request, protocol:choice.protocol}});
}
