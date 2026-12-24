import {
    openDatabase,
    getAllRecords,
    getRecord,
    putRecord,
    deleteRecord
} from "./database.js";
import {
    createBackup,
    inspectBackup,
    restoreBackup
} from "./backup.js";
import { renderTracking } from "./tracking.js";

const main = document.querySelector("#main-content");
const navigation = document.querySelector(".bottom-nav");

let currentPage = "home";
let catalogue = [];
let categories = [];
let routine = null;
let exerciseSearchTerm = "";
let selectedCategory = "";
let activeWorkout = null;
let workoutTimer = null;
let statusTimer = null;

function el(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== "") node.textContent = text;
    return node;
}

function button(text, action, className = "action-button") {
    const node = el("button", className, text);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
}

function showError(message) {
    main.replaceChildren(el("p", "error-message", message));
}

async function loadCatalogue() {
    const response = await fetch("./data/exercises.json");
    if (!response.ok) throw new Error("Could not load the exercise catalogue.");

    const data = await response.json();
    categories = data.categories;
    catalogue = categories.flatMap(category =>
        category.exercises.map(exercise => ({
            ...exercise,
            category: category.name
        }))
    );
}

async function loadRoutine() {
    const routines = await getAllRecords("routines");
    routine = routines.find(item => item.id === "my-overall-routine") || null;

    if (!routine) {
        throw new Error("Your overall routine could not be found.");
    }
}

async function saveRoutine() {
    routine.updatedAt = new Date().toISOString();
    await putRecord("routines", routine);
}

function isInRoutine(id) {
    return routine.exercises.some(exercise => exercise.id === id);
}

function formatTarget(exercise) {
    const parts = [];

    if (exercise.sets !== null && exercise.sets !== undefined) {
        parts.push(`${exercise.sets} sets`);
    }
    if (exercise.reps !== null && exercise.reps !== undefined) {
        parts.push(`${exercise.reps} reps`);
    }
    if (exercise.target !== null && exercise.target !== undefined) {
        parts.push(`${exercise.target} ${exercise.unit || ""}`.trim());
    }

    return parts.length ? parts.join(" · ") : "No target set";
}


async function loadActiveWorkout() {
    const saved = await getRecord("settings", "activeWorkout");
    activeWorkout = saved ? saved.value : null;

    if (activeWorkout && activeWorkout.segmentStartedAt === undefined) {
        activeWorkout.elapsedSeconds = 0;
        activeWorkout.segmentStartedAt = activeWorkout.startedAt;
    }
}

async function saveActiveWorkout() {
    await putRecord("settings", {
        key: "activeWorkout",
        value: activeWorkout
    });
}

function getElapsedSeconds(workout) {
    if (!workout) return 0;

    const savedSeconds = Math.max(0, Number(workout.elapsedSeconds) || 0);

    if (!workout.segmentStartedAt) return Math.floor(savedSeconds);

    const segmentStart = Date.parse(workout.segmentStartedAt);
    if (!Number.isFinite(segmentStart)) return Math.floor(savedSeconds);

    const currentSegment = Math.max(0, (Date.now() - segmentStart) / 1000);
    return Math.floor(savedSeconds + currentSegment);
}

function renderWorkoutStatus() {
    if (!activeWorkout) return null;

    const running = Boolean(activeWorkout.segmentStartedAt);
    const status = el("div", "workout-inline-status");
    const details = el("div", "workout-inline-details");
    const state = el(
        "span",
        running ? "workout-status-running" : "workout-status-paused",
        running ? "RUNNING" : "PAUSED"
    );
    const time = el("span", "workout-status-time", formatElapsed(activeWorkout));
    time.dataset.workoutStatusTime = "true";

    details.append(
        el("span", "workout-inline-label", "ACTIVE WORKOUT"),
        state
    );
    status.append(details, time);
    return status;
}

function updateWorkoutStatusDisplays() {
    if (!activeWorkout) return;

    document.querySelectorAll("[data-workout-status-time]").forEach(display => {
        display.textContent = formatElapsed(activeWorkout);
    });
}

function startStatusTimer() {
    if (statusTimer) clearInterval(statusTimer);

    if (
        !activeWorkout ||
        !["home", "progress"].includes(currentPage)
    ) {
        statusTimer = null;
        return;
    }

    statusTimer = setInterval(updateWorkoutStatusDisplays, 1000);
}

function formatElapsed(workout) {
    const seconds = getElapsedSeconds(workout);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;

    return [hours, minutes, remainder]
        .map(value => String(value).padStart(2, "0"))
        .join(":");
}

async function startWorkout() {
    if (!activeWorkout) {
        if (!routine.exercises.length) return;

        const now = new Date().toISOString();
        activeWorkout = {
            id: `workout-${Date.now()}`,
            routineName: routine.name,
            startedAt: now,
            segmentStartedAt: now,
            elapsedSeconds: 0,
            exercises: routine.exercises.map(exercise => ({
                ...exercise,
                completed: false
            })),
            notes: "",
            status: "active"
        };

        await saveActiveWorkout();
    }

    await renderPage("workout");
}

async function resumeWorkout() {
    if (!activeWorkout) return;

    if (!activeWorkout.segmentStartedAt) {
        activeWorkout.segmentStartedAt = new Date().toISOString();
        activeWorkout.pausedAt = null;
        await saveActiveWorkout();
    }

    await renderPage("workout");
}

async function pauseWorkout() {
    if (!activeWorkout) return;

    activeWorkout.elapsedSeconds = getElapsedSeconds(activeWorkout);
    activeWorkout.segmentStartedAt = null;
    activeWorkout.pausedAt = new Date().toISOString();

    await saveActiveWorkout();
    await renderPage("home");
}

async function finishWorkout() {
    if (!activeWorkout) return;

    const endedAt = new Date().toISOString();
    const durationSeconds = getElapsedSeconds(activeWorkout);

    const completedWorkout = {
        ...activeWorkout,
        endedAt,
        durationSeconds,
        segmentStartedAt: null,
        status: "completed"
    };

    await putRecord("workouts", completedWorkout);
    await deleteRecord("settings", "activeWorkout");

    activeWorkout = null;
    await renderPage("home");
}

function renderWorkout() {
    if (!activeWorkout) {
        main.replaceChildren(
            heading("WORKOUT", "No active workout."),
            button("Return home", () => renderPage("home"))
        );
        return;
    }

    const running = Boolean(activeWorkout.segmentStartedAt);
    const completed = activeWorkout.exercises.filter(item => item.completed);
    const remaining = activeWorkout.exercises.filter(item => !item.completed);

    const header = el("section", "workout-header");
    header.append(
        el("p", "eyebrow", activeWorkout.routineName),
        el("p", "eyebrow", running ? "WORKOUT RUNNING" : "WORKOUT PAUSED")
    );

    const timer = el("p", "workout-timer", formatElapsed(activeWorkout));
    timer.id = "workout-elapsed";

    header.append(
        timer,
        el("p", "workout-count",
            `${completed.length} of ${activeWorkout.exercises.length} completed`)
    );

    function makeExerciseRow(exercise) {
        const label = el("label", "workout-exercise");
        const checkbox = el("input");
        checkbox.type = "checkbox";
        checkbox.checked = Boolean(exercise.completed);

        const name = el("span", "workout-exercise-name", exercise.name);
        const target = el("span", "workout-exercise-target", formatTarget(exercise));

        checkbox.addEventListener("change", async () => {
            exercise.completed = checkbox.checked;
            try {
                await saveActiveWorkout();
                renderWorkout();
            } catch (error) {
                exercise.completed = !checkbox.checked;
                showError(`Could not save exercise progress: ${error.message}`);
                renderWorkout();
            }
        });

        label.append(checkbox, name, target);
        return label;
    }

    const list = el("section", "workout-exercise-list");
    remaining.forEach(exercise => list.append(makeExerciseRow(exercise)));

    if (!remaining.length) {
        list.append(el("p", "workout-all-done", "All exercises completed."));
    }

    const completedSection = el("details", "workout-completed-section");
    completedSection.append(el("summary", "", `Completed (${completed.length})`));
    completed.forEach(exercise => {
        completedSection.append(makeExerciseRow(exercise));
    });

    const notes = el("textarea", "workout-notes");
    notes.rows = 2;
    notes.placeholder = "Optional workout notes...";
    notes.value = activeWorkout.notes || "";
    let notesSaveTimer = null;

    notes.addEventListener("input", () => {
        activeWorkout.notes = notes.value;

        if (notesSaveTimer) clearTimeout(notesSaveTimer);

        notesSaveTimer = setTimeout(async () => {
            notesSaveTimer = null;
            try {
                await saveActiveWorkout();
            } catch (error) {
                showError(`Could not autosave workout notes: ${error.message}`);
            }
        }, 500);
    });

    const noteSection = el("details", "workout-notes-section");
    noteSection.append(
        el("summary", "", "Workout notes (optional)"),
        notes
    );

    const actions = el("div", "workout-actions");

    if (running) {
        actions.append(button("Pause workout", async () => {
            try {
                activeWorkout.notes = notes.value;
                if (notesSaveTimer) clearTimeout(notesSaveTimer);
                notesSaveTimer = null;
                await pauseWorkout();
            } catch (error) {
                showError(`Could not pause workout: ${error.message}`);
            }
        }, "secondary-button"));
    } else {
        actions.append(button("Resume workout", async () => {
            try {
                activeWorkout.notes = notes.value;
                await resumeWorkout();
            } catch (error) {
                showError(`Could not resume workout: ${error.message}`);
            }
        }));
    }

    actions.append(button("Finish and save", async () => {
        try {
            activeWorkout.notes = notes.value;
            if (notesSaveTimer) clearTimeout(notesSaveTimer);
            notesSaveTimer = null;
            await finishWorkout();
        } catch (error) {
            showError(`Could not finish workout: ${error.message}`);
        }
    }));

    main.replaceChildren(header, list, completedSection, noteSection, actions);

    if (workoutTimer) clearInterval(workoutTimer);
    workoutTimer = null;

    if (running) {
        workoutTimer = setInterval(() => {
            const display = document.querySelector("#workout-elapsed");
            if (display) display.textContent = formatElapsed(activeWorkout);
        }, 1000);
    }
}

function heading(title, subtitle) {
    const section = el("div", "page-intro");
    section.append(
        el("h1", "page-heading", title),
        el("p", "body-copy", subtitle)
    );
    return section;
}

function renderHome() {
    const panel = el("section", "panel");
    panel.append(
        el("p", "eyebrow", "YOUR ROUTINE"),
        el("h2", "routine-name", routine.name),
        el("p", "body-copy", `${routine.exercises.length} exercises in your routine`),
        button(
            !activeWorkout
                ? "Start workout"
                : activeWorkout.segmentStartedAt
                    ? "Open active workout"
                    : "Resume paused workout",
            () => {
                const action = !activeWorkout
                    ? startWorkout()
                    : activeWorkout.segmentStartedAt
                        ? renderPage("workout")
                        : resumeWorkout();
                action.catch(error => showError(error.message));
            }
        ),
        button("Browse exercise library", () => renderPage("exercises"), "secondary-button")
    );

    const status = renderWorkoutStatus();
    if (status) panel.insertBefore(status, panel.querySelector("button"));

    const list = el("section", "routine-list");

    if (routine.exercises.length === 0) {
        list.append(
            el("div", "empty-state",
                "Your routine is empty. Browse the exercise library to start building it.")
        );
    } else {
        routine.exercises.forEach(exercise => {
            const card = el("article", "routine-item");
            const details = el("div", "exercise-details");

            details.append(
                el("h3", "exercise-name", exercise.name),
                el("p", "exercise-category", exercise.category),
                el("p", "body-copy", formatTarget(exercise))
            );

            const actions = el("div", "exercise-actions");
            actions.append(
                button("Edit targets", () => editExercise(exercise)),
                button("Remove", () => removeExercise(exercise.id), "secondary-button")
            );

            card.append(details, actions);
            list.append(card);
        });
    }

    main.replaceChildren(
        heading("HOME", "Your personal fitness routine."),
        panel,
        list
    );

    startStatusTimer();
}

function renderExerciseResults() {
    const search = document.querySelector("#exercise-search");
    const filter = document.querySelector("#category-filter");
    const results = document.querySelector("#exercise-results");

    if (!search || !filter || !results) return;

    const term = search.value.trim().toLowerCase();
    const category = filter.value;

    const matches = catalogue.filter(exercise =>
        exercise.name.toLowerCase().includes(term) &&
        (!category || exercise.category === category)
    );

    results.replaceChildren();
    results.append(
        el("p", "body-copy exercise-results-count",
            `${matches.length} of ${catalogue.length} exercises`)
    );

    if (!matches.length) {
        results.append(el("div", "empty-state", "No matching exercises found."));
        return;
    }

    const grid = el("div", "exercise-grid");

    matches.forEach(exercise => {
        const row = el("article", "exercise-card");
        const details = el("div", "exercise-card-details");
        const added = isInRoutine(exercise.id);

        details.append(
            el("h3", "exercise-name", exercise.name),
            el("span", "exercise-category", exercise.category),
            el("span", "exercise-card-target", formatTarget(exercise.defaults))
        );

        const action = added
            ? button("Edit", () => {
                const saved = routine.exercises.find(item => item.id === exercise.id);
                if (saved) editExercise(saved);
            }, "secondary-button")
            : button("Add", () => addExercise(exercise));

        row.append(details, action);
        grid.append(row);
    });

    results.append(grid);
}

function renderExercises() {
    const toolbar = el("section", "exercise-toolbar");

    const searchLabel = el("label", "field-label", "Search exercises");
    const search = el("input", "form-control");
    search.type = "search";
    search.id = "exercise-search";
    search.placeholder = "Type an exercise name...";
    search.value = exerciseSearchTerm;
    search.autocomplete = "off";
    searchLabel.append(search);

    const categoryLabel = el("label", "field-label", "Filter by category");
    const filter = el("select", "form-control");
    filter.id = "category-filter";

    const allOption = el("option", "", "All categories");
    allOption.value = "";
    filter.append(allOption);

    categories.forEach(category => {
        const option = el("option", "", category.name);
        option.value = category.name;
        filter.append(option);
    });

    filter.value = selectedCategory;
    categoryLabel.append(filter);
    toolbar.append(searchLabel, categoryLabel);

    const results = el("section", "");
    results.id = "exercise-results";

    main.replaceChildren(
        heading("EXERCISES", "Browse the built-in exercise catalogue."),
        toolbar,
        results
    );

    search.addEventListener("input", () => {
        exerciseSearchTerm = search.value;
        renderExerciseResults();
    });

    filter.addEventListener("change", () => {
        selectedCategory = filter.value;
        renderExerciseResults();
    });

    renderExerciseResults();
}

function editExercise(exercise) {
    const dialog = document.createElement("dialog");
    dialog.className = "target-dialog";

    const form = el("form", "target-form");
    form.method = "dialog";

    form.append(
        el("h2", "routine-name", exercise.name),
        el("p", "body-copy", "Edit the targets for your routine.")
    );

    const fields = [
        { key: "sets", label: "Sets", type: "number", step: "1" },
        { key: "reps", label: "Repetitions", type: "number", step: "1" },
        { key: "target", label: "Weight or duration target", type: "number", step: "any" },
        { key: "unit", label: "Unit (kg, minutes, km, etc.)", type: "text" }
    ];

    const inputs = {};

    fields.forEach(field => {
        const label = el("label", "field-label", field.label);
        const input = el("input", "form-control");
        input.type = field.type;
        input.name = field.key;
        input.value = exercise[field.key] ?? "";
        if (field.step) input.step = field.step;
        if (field.type === "number") input.min = "0";

        label.append(input);
        form.append(label);
        inputs[field.key] = input;
    });

    const actions = el("div", "dialog-actions");
    const cancel = button("Cancel", () => dialog.close(), "secondary-button");
    const save = el("button", "action-button", "Save targets");
    save.type = "submit";
    actions.append(cancel, save);
    form.append(actions);

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const sets = inputs.sets.value.trim();
        const reps = inputs.reps.value.trim();
        const target = inputs.target.value.trim();

        if (
            (sets && (!Number.isInteger(Number(sets)) || Number(sets) < 0)) ||
            (reps && (!Number.isInteger(Number(reps)) || Number(reps) < 0)) ||
            (target && (!Number.isFinite(Number(target)) || Number(target) < 0))
        ) {
            alert("Enter valid non-negative numbers for your targets.");
            return;
        }

        exercise.sets = sets === "" ? null : Number(sets);
        exercise.reps = reps === "" ? null : Number(reps);
        exercise.target = target === "" ? null : Number(target);
        exercise.unit = inputs.unit.value.trim();

        try {
            await saveRoutine();
            dialog.close();
            dialog.remove();
            await refreshPage();
        } catch (error) {
            alert(`Could not save your targets: ${error.message}`);
        }
    });

    dialog.append(form);
    document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    dialog.showModal();
}

async function addExercise(exercise) {
    if (isInRoutine(exercise.id)) return;

    const defaults = exercise.defaults;

    const savedExercise = {
        id: exercise.id,
        name: exercise.name,
        category: exercise.category,
        sets: defaults.sets,
        reps: defaults.reps,
        target: defaults.target,
        unit: defaults.unit
    };

    routine.exercises.push(savedExercise);

    try {
        await saveRoutine();
        await refreshPage();
    } catch (error) {
        routine.exercises = routine.exercises.filter(
            item => item.id !== exercise.id
        );
        showError(`Could not add the exercise: ${error.message}`);
    }
}

async function removeExercise(id) {
    const exercise = routine.exercises.find(item => item.id === id);
    if (!exercise) return;


    const previous = [...routine.exercises];
    routine.exercises = routine.exercises.filter(item => item.id !== id);

    try {
        await saveRoutine();
        await refreshPage();
    } catch (error) {
        routine.exercises = previous;
        showError(`Could not remove the exercise: ${error.message}`);
    }
}

async function renderProgress() {
    const workouts = await getAllRecords("workouts");
    const completed = workouts
        .filter(workout =>
            ["done", "completed"].includes(String(workout.status || "").toLowerCase())
        )
        .sort((a, b) =>
            Date.parse(b.endedAt || b.startedAt || 0) -
            Date.parse(a.endedAt || a.startedAt || 0)
        );

    const totalSeconds = completed.reduce(
        (sum, workout) => sum + Math.max(0, Number(workout.durationSeconds) || 0),
        0
    );

    const averageSeconds = completed.length
        ? totalSeconds / completed.length
        : 0;

    const allExercises = completed.flatMap(workout =>
        Array.isArray(workout.exercises) ? workout.exercises : []
    );

    const completedExercises = allExercises.filter(item => item.completed).length;
    const completionPercent = allExercises.length
        ? Math.round(completedExercises / allExercises.length * 100)
        : 0;

    function formatDuration(seconds) {
        const minutes = Math.round(seconds / 60);
        const hours = Math.floor(minutes / 60);
        const remaining = minutes % 60;
        return hours ? `${hours}h ${remaining}m` : `${minutes}m`;
    }

    function dateKey(date) {
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    // Build seven local calendar days, including today.
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const days = [];
    for (let offset = 6; offset >= 0; offset--) {
        const date = new Date(today);
        date.setDate(today.getDate() - offset);
        days.push({
            date,
            key: dateKey(date),
            seconds: 0
        });
    }

    const dayLookup = new Map(days.map(day => [day.key, day]));

    completed.forEach(workout => {
        const dateValue = workout.endedAt || workout.startedAt;
        if (!dateValue) return;

        const date = new Date(dateValue);
        if (Number.isNaN(date.getTime())) return;

        const day = dayLookup.get(dateKey(date));
        if (day) {
            day.seconds += Math.max(0, Number(workout.durationSeconds) || 0);
        }
    });

    const maxMinutes = Math.max(
        1,
        ...days.map(day => Math.round(day.seconds / 60))
    );

    // All-time overview.
    const overview = el("section", "progress-overview");
    overview.append(
        el("p", "eyebrow", "ALL-TIME ACTIVITY")
    );

    const metrics = el("div", "progress-metrics");

    [
        [String(completed.length), "Workouts"],
        [formatDuration(totalSeconds), "Active time"],
        [formatDuration(averageSeconds), "Average session"],
        [`${completedExercises}/${allExercises.length}`, "Exercises completed"]
    ].forEach(([value, label]) => {
        const metric = el("div", "progress-metric");
        metric.append(
            el("strong", "progress-metric-value", value),
            el("span", "progress-metric-label", label)
        );
        metrics.append(metric);
    });

    overview.append(metrics);

    // Exercise completion bar, based only on saved workout records.
    const completion = el("section", "progress-completion");
    const completionHeading = el("div", "progress-completion-heading");
    completionHeading.append(
        el("span", "", "Exercise completion"),
        el("strong", "", `${completionPercent}%`)
    );

    const completionTrack = el("div", "progress-bar-track");
    const completionFill = el("div", "progress-bar-fill");
    completionFill.style.width = `${completionPercent}%`;
    completionTrack.append(completionFill);
    completionTrack.setAttribute("role", "progressbar");
    completionTrack.setAttribute("aria-label", "Exercise completion across recorded workouts");
    completionTrack.setAttribute("aria-valuemin", "0");
    completionTrack.setAttribute("aria-valuemax", "100");
    completionTrack.setAttribute("aria-valuenow", String(completionPercent));

    completion.append(completionHeading, completionTrack);
    if (!allExercises.length) {
        completion.append(
            el("p", "body-copy", "Completion figures will appear after your first saved workout.")
        );
    }
    overview.append(completion);

    // Seven-day active-time chart.
    const chartSection = el("section", "progress-chart-section");
    chartSection.append(
        el("p", "eyebrow", "LAST 7 DAYS"),
        el("h2", "progress-section-title", "Daily workout time"),
        el("p", "body-copy", "Minutes recorded each day.")
    );

    const chart = el("div", "progress-chart");

    days.forEach(day => {
        const minutes = Math.round(day.seconds / 60);
        const column = el("div", "progress-chart-column");
        const value = el("span", "progress-chart-value", String(minutes));

        const barArea = el("div", "progress-chart-bar-area");
        const bar = el("div", "progress-chart-bar");
        bar.style.height = `${minutes ? Math.max(3, minutes / maxMinutes * 100) : 0}%`;
        bar.setAttribute("aria-hidden", "true");
        barArea.append(bar);

        const label = el(
            "span",
            "progress-chart-day",
            day.date.toLocaleDateString(undefined, { weekday: "short" })
        );

        column.append(value, barArea, label);
        chart.append(column);
    });

    chartSection.append(chart);

    // Current Monday-to-Sunday weekly targets.
    const savedTargets = await getRecord("settings", "weeklyTargets");
    const weeklyTargets = savedTargets?.value || {
        sessions: 3,
        minutes: 150
    };

    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));

    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);

    const thisWeek = completed.filter(workout => {
        const value = workout.endedAt || workout.startedAt;
        if (!value) return false;

        const date = new Date(value);
        return !Number.isNaN(date.getTime()) &&
            date >= weekStart && date < weekEnd;
    });

    const weeklySessions = thisWeek.length;
    const weeklyMinutes = Math.round(
        thisWeek.reduce(
            (sum, workout) =>
                sum + Math.max(0, Number(workout.durationSeconds) || 0),
            0
        ) / 60
    );

    const weeklySection = el("section", "progress-weekly");
    weeklySection.append(
        el("p", "eyebrow", "THIS WEEK"),
        el("h2", "progress-section-title", "Weekly targets"),
        el("p", "body-copy", "Monday to Sunday · completed workouts.")
    );

    function addWeeklyTarget(label, actual, target, unit) {
        const safeTarget = Math.max(1, Number(target) || 1);
        const percent = Math.min(100, Math.round(actual / safeTarget * 100));

        const headingRow = el("div", "progress-completion-heading");
        headingRow.append(
            el("span", "", label),
            el("strong", "", `${actual} / ${safeTarget} ${unit}`)
        );

        const track = el("div", "progress-bar-track");
        const fill = el("div", "progress-bar-fill");
        fill.style.width = `${percent}%`;
        track.append(fill);
        track.setAttribute("role", "progressbar");
        track.setAttribute("aria-label", `${label} progress`);
        track.setAttribute("aria-valuemin", "0");
        track.setAttribute("aria-valuemax", String(safeTarget));
        track.setAttribute("aria-valuenow", String(Math.min(actual, safeTarget)));

        weeklySection.append(headingRow, track);
    }

    addWeeklyTarget(
        "Workout sessions",
        weeklySessions,
        weeklyTargets.sessions,
        "sessions"
    );

    addWeeklyTarget(
        "Active workout time",
        weeklyMinutes,
        weeklyTargets.minutes,
        "minutes"
    );

    const editTargets = button("Edit weekly targets", () => {
        const dialog = document.createElement("dialog");
        dialog.className = "target-dialog";

        const form = el("form", "target-form");
        form.method = "dialog";
        form.append(
            el("h2", "routine-name", "Weekly targets"),
            el("p", "body-copy", "Set your weekly workout goals.")
        );

        const fields = [
            {
                key: "sessions",
                label: "Workout sessions per week",
                min: 1,
                max: 21,
                value: weeklyTargets.sessions
            },
            {
                key: "minutes",
                label: "Active minutes per week",
                min: 1,
                max: 10080,
                value: weeklyTargets.minutes
            }
        ];

        const inputs = {};

        fields.forEach(field => {
            const label = el("label", "field-label", field.label);
            const input = el("input", "form-control");
            input.type = "number";
            input.min = String(field.min);
            input.max = String(field.max);
            input.step = "1";
            input.required = true;
            input.value = String(field.value);
            label.append(input);
            form.append(label);
            inputs[field.key] = input;
        });

        const actions = el("div", "dialog-actions");
        actions.append(
            button("Cancel", () => dialog.close(), "secondary-button")
        );

        const save = el("button", "action-button", "Save targets");
        save.type = "submit";
        actions.append(save);
        form.append(actions);

        form.addEventListener("submit", async event => {
            event.preventDefault();

            const sessions = Number(inputs.sessions.value);
            const minutes = Number(inputs.minutes.value);

            if (
                !Number.isInteger(sessions) || sessions < 1 || sessions > 21 ||
                !Number.isInteger(minutes) || minutes < 1 || minutes > 10080
            ) {
                alert("Enter whole numbers within the displayed limits.");
                return;
            }

            save.disabled = true;

            try {
                await putRecord("settings", {
                    key: "weeklyTargets",
                    value: { sessions, minutes }
                });

                dialog.close();
                dialog.remove();
                await renderProgress();
            } catch (error) {
                alert(`Could not save weekly targets: ${error.message}`);
                save.disabled = false;
            }
        });

        dialog.append(form);
        document.body.append(dialog);
        dialog.addEventListener("close", () => dialog.remove(), { once: true });
        dialog.showModal();
    });

    weeklySection.append(editTargets);

    // Workout history.
    const historySection = el("section", "progress-history");
    historySection.append(
        el("p", "eyebrow", "YOUR RECORD"),
        el("h2", "progress-section-title", "Workout history")
    );

    const history = el("div", "routine-list");

    if (!completed.length) {
        history.append(
            el("p", "empty-state", "Your completed workouts will appear here.")
        );
    } else {
        completed.forEach(workout => {
            const item = el("article", "routine-item");
            const details = el("div", "exercise-details");

            const dateValue = workout.endedAt || workout.startedAt;
            const date = dateValue && !Number.isNaN(Date.parse(dateValue))
                ? new Date(dateValue).toLocaleString()
                : "Date unavailable";

            const exercises = Array.isArray(workout.exercises)
                ? workout.exercises
                : [];
            const done = exercises.filter(exercise => exercise.completed).length;

            details.append(
                el("h3", "exercise-name", workout.routineName || "Workout"),
                el("p", "exercise-category", date),
                el(
                    "p",
                    "body-copy",
                    `${formatDuration(Math.max(0, Number(workout.durationSeconds) || 0))} · ${done} of ${exercises.length} exercises completed`
                )
            );

            if (workout.notes) {
                details.append(el("p", "body-copy", `Notes: ${workout.notes}`));
            }

            item.append(details);
            history.append(item);
        });
    }

    historySection.append(history);

    const content = [
        heading("PROGRESS", "Your activity, trends and workout history."),
        overview,
        weeklySection,
        chartSection
    ];

    const status = renderWorkoutStatus();
    if (status) content.push(status);

    content.push(historySection);
    main.replaceChildren(...content);

    startStatusTimer();
}
function renderMore() {
    const title = heading("MORE", "Manage your personal data.");
    const section = el("section");
    section.append(
        el("h2", "routine-name", "Data backup"),
        el(
            "p",
            "body-copy",
            "Export your routines, workouts, tracking and settings to a file stored on your device."
        )
    );

    const exportButton = button("Export personal data", async () => {
        try {
            status.textContent = "Preparing your backup...";
            const backup = await createBackup();
            const blob = new Blob(
                [JSON.stringify(backup, null, 2)],
                { type: "application/json" }
            );
            const url = URL.createObjectURL(blob);
            const link = el("a");
            link.href = url;
            link.download = `higgin-move-backup-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.append(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            status.textContent = "Backup exported. Keep the file somewhere safe.";
        } catch (error) {
            status.textContent = `Export failed: ${error.message}`;
        }
    });

    const importHeading = el("h2", "routine-name", "Restore personal data");
    const importDescription = el(
        "p",
        "body-copy",
        "Choose a previous Higgin Move backup. Its contents will be checked before your existing personal data is replaced."
    );

    const fileLabel = el("label", "field-label", "Select backup file");
    const fileInput = el("input", "form-control");
    fileInput.type = "file";
    fileInput.accept = ".json,application/json";
    fileLabel.append(fileInput);

    const status = el("p", "body-copy backup-status");
    status.setAttribute("aria-live", "polite");

    fileInput.addEventListener("change", async () => {
        const file = fileInput.files?.[0];
        if (!file) return;

        try {
            status.textContent = "Checking backup file...";
            const jsonText = await file.text();
            const summary = inspectBackup(jsonText);

            const counts = Object.entries(summary.counts)
                .map(([name, count]) => `${name}: ${count}`)
                .join("\n");

            const details =
                `Backup date: ${summary.exportedAt}\n${counts}`;

            if (!window.confirm(
                `${details}\n\nRestoring will replace ALL existing personal data in Higgin Move. Continue?`
            )) {
                status.textContent = "Restore cancelled. Your existing data is unchanged.";
                fileInput.value = "";
                return;
            }

            let includeActiveWorkout = true;

            if (summary.hasActiveWorkout) {
                includeActiveWorkout = window.confirm(
                    "This backup contains an active workout.\n\nOK: restore it.\nCancel: restore without it."
                );
            }

            status.textContent = "Restoring backup...";
            const restored = await restoreBackup(jsonText, {
                includeActiveWorkout
            });

            await loadRoutine();
            await loadActiveWorkout();
            await renderPage("more");

            const currentStatus = main.querySelector(".backup-status");
            if (currentStatus) {
                currentStatus.textContent =
                    `Restore complete. Routines: ${restored.routines}, workouts: ${restored.workouts}, tracking records: ${restored.tracking}, settings: ${restored.settings}.`;
            }
        } catch (error) {
            status.textContent = `Restore failed: ${error.message}`;
        } finally {
            fileInput.value = "";
        }
    });

    const resetSection = el("section", "tracking-section");
    resetSection.append(
        el("h2", "routine-name", "Data management"),
        el("p", "body-copy", "These actions affect different parts of your saved information. Read each confirmation carefully.")
    );

    const resetWorkoutButton = button("Reset workout history", async () => {
        if (!window.confirm(
            "Delete all completed workout history? Your routine, tracking records, settings and active workout will be retained."
        )) return;

        try {
            const workouts = await getAllRecords("workouts");
            for (const workout of workouts) {
                await deleteRecord("workouts", workout.id);
            }
            status.textContent = `Workout history reset. ${workouts.length} records deleted.`;
        } catch (error) {
            status.textContent = `Could not reset workout history: ${error.message}`;
        }
    });

    const resetTargetsButton = button("Reset exercise targets", async () => {
        if (!window.confirm(
            "Restore the exercises in your current routine to their built-in catalogue targets?"
        )) return;

        try {
            routine.exercises = routine.exercises.map(exercise => {
                const original = catalogue.find(item => item.id === exercise.id);
                if (!original) return exercise;

                return {
                    ...exercise,
                    ...original.defaults
                };
            });

            await saveRoutine();
            status.textContent = "Exercise targets restored to catalogue defaults.";
        } catch (error) {
            status.textContent = `Could not reset exercise targets: ${error.message}`;
        }
    });

    const clearAllButton = button("Clear all personal data", async () => {
        if (!window.confirm(
            "WARNING: This will permanently delete all routines, workout history, tracking records, settings and any active workout. The built-in exercise catalogue will remain. Export a backup first. Continue?"
        )) return;

        if (!window.confirm(
            "Final confirmation: clear ALL personal data and return Higgin Move to its clean-install state?"
        )) return;

        try {
            const stores = ["routines", "workouts", "tracking", "settings"];

            for (const store of stores) {
                const records = await getAllRecords(store);
                for (const record of records) {
                    await deleteRecord(store, record.id);
                }
            }

            const now = new Date().toISOString();

            await putRecord("routines", {
                id: "my-overall-routine",
                name: "My Overall Routine",
                exercises: [],
                createdAt: now,
                updatedAt: now
            });

            activeWorkout = null;
            if (workoutTimer) clearInterval(workoutTimer);
            if (statusTimer) clearInterval(statusTimer);
            workoutTimer = null;
            statusTimer = null;

            await loadRoutine();
            await loadActiveWorkout();
            await renderPage("more");

            const currentStatus = main.querySelector(".backup-status");
            if (currentStatus) {
                currentStatus.textContent =
                    "All personal data cleared. Your built-in exercise catalogue remains available.";
            }
        } catch (error) {
            status.textContent = `Could not clear all personal data: ${error.message}`;
        }
    });

    resetSection.append(
        el("h3", "routine-name", "Workout history"),
        el("p", "body-copy", "Delete completed workout records without changing your routine or tracking."),
        resetWorkoutButton,
        el("h3", "routine-name", "Exercise targets"),
        el("p", "body-copy", "Restore targets for exercises in your current routine to their original catalogue values."),
        resetTargetsButton,
        el("h3", "routine-name", "Clear all personal data"),
        el("p", "body-copy", "Return to a clean-install state. Your built-in exercise catalogue is retained."),
        clearAllButton
    );

    const information = el("section", "tracking-section");
    information.append(
        el("h2", "routine-name", "About Higgin Move"),
        el("p", "body-copy", "Higgin Move stores personal information locally in this browser using IndexedDB. It does not require an account or cloud synchronisation."),
        el("p", "body-copy", "Browser storage can be cleared by the device or browser. Export backups regularly and keep them somewhere safe.")
    );

    section.append(
        exportButton,
        el("p", "body-copy", "Restore"),
        importDescription,
        fileLabel,
        status,
        resetSection,
        information
    );

    main.replaceChildren(title, section);
}

async function refreshPage() {
    await loadRoutine();
    await renderPage(currentPage);
}

async function renderPage(page) {
    currentPage = page;

    if (page !== "workout" && workoutTimer) {
        clearInterval(workoutTimer);
        workoutTimer = null;
    }

    if (page !== "home" && page !== "progress" && statusTimer) {
        clearInterval(statusTimer);
        statusTimer = null;
    }

    navigation.querySelectorAll("button").forEach(item => {
        if (item.dataset.page === page) {
            item.setAttribute("aria-current", "page");
        } else {
            item.removeAttribute("aria-current");
        }
    });

    if (page === "home") renderHome();
    else if (page === "exercises") renderExercises();
    else if (page === "workout") renderWorkout();
    else if (page === "progress") await renderProgress();
    else if (page === "tracking") await renderTracking(main);
    else if (page === "more") renderMore();
}

const exercisesButton = el("button", "", "Exercises");
exercisesButton.type = "button";
exercisesButton.dataset.page = "exercises";
navigation.insertBefore(exercisesButton, navigation.children[1]);

const trackingButton = el("button", "", "Tracking");
trackingButton.type = "button";
trackingButton.dataset.page = "tracking";
navigation.insertBefore(trackingButton, navigation.children[3]);

navigation.addEventListener("click", event => {
    const target = event.target.closest("button[data-page]");
    if (!target) return;

    renderPage(target.dataset.page).catch(error => showError(error.message));
});

async function startApp() {
    try {
        await openDatabase();
        await loadCatalogue();
        await loadRoutine();
        await loadActiveWorkout();
        await renderPage("home");
    } catch (error) {
        showError(`Higgin Move could not start: ${error.message}`);
    }
}

startApp();
