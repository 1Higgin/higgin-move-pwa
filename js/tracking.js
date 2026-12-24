import { getAllRecords, getRecord, putRecord } from "./database.js";

function el(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== "") node.textContent = text;
    return node;
}

function localDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function addField(parent, labelText, name, options = {}) {
    const label = el("label", "field-label", labelText);
    const input = el(options.multiline ? "textarea" : "input", "form-control");

    input.name = name;

    if (options.multiline) {
        input.rows = 3;
        input.maxLength = 2000;
    } else {
        input.type = options.type || "number";
        if (options.min !== undefined) input.min = String(options.min);
        if (options.max !== undefined) input.max = String(options.max);
        if (options.step !== undefined) input.step = String(options.step);
        if (options.placeholder) input.placeholder = options.placeholder;
    }

    label.append(input);
    parent.append(label);
    return input;
}

function optionalNumber(value) {
    if (value.trim() === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function displayNumber(value, suffix = "") {
    return value === null || value === undefined || value === ""
        ? ""
        : `${value}${suffix}`;
}

export async function renderTracking(main) {
    const title = el("section", "page-intro");
    title.append(
        el("p", "eyebrow", "PERSONAL TRACKING"),
        el("h1", "page-heading", "Daily tracking"),
        el("p", "body-copy", "Optional records for hydration, nutrition, sleep and measurements.")
    );

    const dateLabel = el("label", "field-label", "Record date");
    const dateInput = el("input", "form-control");
    dateInput.type = "date";
    dateInput.value = localDateKey();
    dateLabel.append(dateInput);

    const form = el("form", "tracking-form");

    const hydration = el("section", "tracking-section");
    hydration.append(
        el("p", "eyebrow", "01 · HYDRATION"),
        el("h2", "routine-name", "Water intake")
    );
    const waterInput = addField(hydration, "Water consumed (ml)", "waterMl", {
        min: 0, max: 20000, step: 50, placeholder: "e.g. 1500"
    });
    const waterTargetInput = addField(hydration, "Daily water target (ml)", "waterTargetMl", {
        min: 0, max: 20000, step: 50, placeholder: "e.g. 2000"
    });

    const nutrition = el("section", "tracking-section");
    nutrition.append(
        el("p", "eyebrow", "02 · NUTRITION"),
        el("h2", "routine-name", "Food and nutrition")
    );
    const nutritionNotes = addField(nutrition, "Food notes", "nutritionNotes", {
        multiline: true
    });
    const caloriesInput = addField(nutrition, "Calories (optional)", "calories", {
        min: 0, max: 20000, step: 1
    });
    const proteinInput = addField(nutrition, "Protein (grams, optional)", "proteinGrams", {
        min: 0, max: 1000, step: 1
    });

    const sleep = el("section", "tracking-section");
    sleep.append(
        el("p", "eyebrow", "03 · SLEEP"),
        el("h2", "routine-name", "Sleep record")
    );
    const sleepInput = addField(sleep, "Hours slept", "sleepHours", {
        min: 0, max: 24, step: 0.25, placeholder: "e.g. 7.5"
    });

    const qualityLabel = el("label", "field-label", "Sleep quality (optional)");
    const qualityInput = el("select", "form-control");
    qualityInput.name = "sleepQuality";
    [
        ["", "Not recorded"],
        ["1", "1 · Very poor"],
        ["2", "2 · Poor"],
        ["3", "3 · Average"],
        ["4", "4 · Good"],
        ["5", "5 · Very good"]
    ].forEach(([value, text]) => {
        const option = el("option", "", text);
        option.value = value;
        qualityInput.append(option);
    });
    qualityLabel.append(qualityInput);
    sleep.append(qualityLabel);

    const measurements = el("section", "tracking-section");
    measurements.append(
        el("p", "eyebrow", "04 · MEASUREMENTS"),
        el("h2", "routine-name", "Body measurements"),
        el("p", "body-copy", "All measurements are optional. Weight is in kg; other measurements are in cm.")
    );
    const weightInput = addField(measurements, "Weight (kg)", "weightKg", {
        min: 0, max: 1000, step: 0.1
    });
    const waistInput = addField(measurements, "Waist (cm)", "waistCm", {
        min: 0, max: 500, step: 0.1
    });
    const chestInput = addField(measurements, "Chest (cm)", "chestCm", {
        min: 0, max: 500, step: 0.1
    });
    const hipsInput = addField(measurements, "Hips (cm)", "hipsCm", {
        min: 0, max: 500, step: 0.1
    });

    const status = el("p", "body-copy tracking-status");
    status.setAttribute("aria-live", "polite");

    const save = el("button", "action-button", "Save daily record");
    save.type = "submit";

    form.append(
        hydration,
        nutrition,
        sleep,
        measurements,
        save,
        status
    );

    const historySection = el("section", "tracking-history");
    historySection.append(
        el("p", "eyebrow", "YOUR RECORD"),
        el("h2", "progress-section-title", "Previous entries")
    );
    const historyList = el("div", "routine-list");
    historySection.append(historyList);

    async function loadDate() {
        const date = dateInput.value;
        if (!date) return;

        const record = await getRecord("tracking", `daily-${date}`);

        waterInput.value = record?.waterMl ?? "";
        waterTargetInput.value = record?.waterTargetMl ?? "";
        nutritionNotes.value = record?.nutritionNotes ?? "";
        caloriesInput.value = record?.calories ?? "";
        proteinInput.value = record?.proteinGrams ?? "";
        sleepInput.value = record?.sleepHours ?? "";
        qualityInput.value = record?.sleepQuality ?? "";
        weightInput.value = record?.weightKg ?? "";
        waistInput.value = record?.waistCm ?? "";
        chestInput.value = record?.chestCm ?? "";
        hipsInput.value = record?.hipsCm ?? "";

        status.textContent = record
            ? "Existing record loaded. Changes can be saved."
            : "No record for this date yet.";
    }

    async function refreshHistory() {
        const records = (await getAllRecords("tracking"))
            .filter(record => record.date)
            .sort((a, b) => b.date.localeCompare(a.date));

        historyList.replaceChildren();

        if (!records.length) {
            historyList.append(
                el("p", "empty-state", "Your saved tracking entries will appear here.")
            );
            return;
        }

        records.slice(0, 20).forEach(record => {
            const item = el("article", "routine-item");
            const details = el("div", "exercise-details");

            const dateButton = el("button", "action-button", record.date);
            dateButton.type = "button";
            dateButton.addEventListener("click", async () => {
                dateInput.value = record.date;
                await loadDate();
                window.scrollTo({ top: 0, behavior: "smooth" });
            });

            const summary = [];
            if (record.waterMl !== null && record.waterMl !== undefined) {
                summary.push(`Water: ${record.waterMl} ml`);
            }
            if (record.sleepHours !== null && record.sleepHours !== undefined) {
                summary.push(`Sleep: ${record.sleepHours} hours`);
            }
            if (record.weightKg !== null && record.weightKg !== undefined) {
                summary.push(`Weight: ${record.weightKg} kg`);
            }
            if (record.nutritionNotes) summary.push("Nutrition notes saved");

            details.append(dateButton);
            details.append(
                el("p", "body-copy", summary.length ? summary.join(" · ") : "Tracking entry")
            );
            item.append(details);
            historyList.append(item);
        });
    }

    dateInput.addEventListener("change", () => {
        loadDate().catch(error => {
            status.textContent = `Could not load this date: ${error.message}`;
        });
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const date = dateInput.value;
        if (!date) {
            status.textContent = "Choose a date first.";
            return;
        }

        const numericFields = [
            waterInput, waterTargetInput, caloriesInput, proteinInput,
            sleepInput, weightInput, waistInput, chestInput, hipsInput
        ];

        if (numericFields.some(input =>
            input.value.trim() !== "" &&
            (!Number.isFinite(Number(input.value)) || Number(input.value) < 0)
        )) {
            status.textContent = "Check the numeric fields. Values must be zero or greater.";
            return;
        }

        const record = {
            id: `daily-${date}`,
            date,
            waterMl: optionalNumber(waterInput.value),
            waterTargetMl: optionalNumber(waterTargetInput.value),
            nutritionNotes: nutritionNotes.value.trim(),
            calories: optionalNumber(caloriesInput.value),
            proteinGrams: optionalNumber(proteinInput.value),
            sleepHours: optionalNumber(sleepInput.value),
            sleepQuality: qualityInput.value ? Number(qualityInput.value) : null,
            weightKg: optionalNumber(weightInput.value),
            waistCm: optionalNumber(waistInput.value),
            chestCm: optionalNumber(chestInput.value),
            hipsCm: optionalNumber(hipsInput.value),
            updatedAt: new Date().toISOString()
        };

        save.disabled = true;
        status.textContent = "Saving...";

        try {
            await putRecord("tracking", record);
            status.textContent = `Record saved for ${date}.`;
            await refreshHistory();
        } catch (error) {
            status.textContent = `Could not save record: ${error.message}`;
        } finally {
            save.disabled = false;
        }
    });

    main.replaceChildren(title, dateLabel, form, historySection);

    await loadDate();
    await refreshHistory();
}
