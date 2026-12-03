// ============================================================
// DOM REFERENCES
// ============================================================
const testWrapper = document.querySelector(".test-wrapper");
const testArea = document.querySelector("#test-area");
const originTextElement = document.querySelector("#origin-text p");
const resetButton = document.querySelector("#reset");
const theTimer = document.querySelector(".timer");

const wpmDisplay = document.querySelector("#wpm");
const errorDisplay = document.querySelector("#errors");
const progressTrack = document.querySelector("#progress-track");
const progressFill = document.querySelector("#progress-fill");
const progressLabel = document.querySelector("#progress-label");
const scoreList = document.querySelector("#high-scores");
const clearScoresButton = document.querySelector("#clear-scores");

// ============================================================
// DATA: at least 5 paragraphs for content randomization
// ============================================================
const textOptions = [
    "The quick brown fox jumps over the lazy dog while the sun sets slowly behind the distant mountains.",
    "Programming is the art of telling a computer exactly what to do, one careful step at a time.",
    "A journey of a thousand miles begins with a single step, but it helps to pack a good pair of shoes.",
    "Practice makes progress, and every small improvement in speed and accuracy adds up over time.",
    "Rain tapped against the window as she opened the old book and began to read the first chapter.",
    "Good code is like a good joke: if you have to explain it, it is probably not that good."
];

// ============================================================
// STATE: values that change while the test runs
// ============================================================
let originText = "";          // the paragraph currently being typed
let timerInterval = null;     // holds the setInterval id (null = timer not running)
let startTime = 0;            // Date.now() value when the first key was pressed
let elapsedHundredths = 0;    // time elapsed, in hundredths of a second
let errorCount = 0;           // number of mistakes this session
let wasCorrect = true;        // was the input correct after the previous keystroke?
let testFinished = false;     // true once the text has been matched exactly

const STORAGE_KEY = "typingTestTopScores"; // the localStorage key for our scores
const MAX_SCORES = 3;                      // we only keep the top three

// ============================================================
// TIMER
// ============================================================

// Add leading zero to numbers 9 or below (purely for aesthetics):
function leadingZero(time) {
    return time <= 9 ? "0" + time : String(time);
}

// Convert hundredths of a second into a "MM:SS:HH" string.
function formatTime(totalHundredths) {
    const minutes = Math.floor(totalHundredths / 6000);
    const seconds = Math.floor(totalHundredths / 100) % 60;
    const hundredths = totalHundredths % 100;
    return leadingZero(minutes) + ":" + leadingZero(seconds) + ":" + leadingZero(hundredths);
}

// Run a standard minute/second/hundredths timer (called every 10ms).
// We measure real elapsed time with Date.now() so the clock never drifts.
function runTimer() {
    elapsedHundredths = Math.floor((Date.now() - startTime) / 10);
    theTimer.innerHTML = formatTime(elapsedHundredths);
    updateLiveWpm();
}

// Start the timer (only if it is not already running):
function startTimer() {
    if (timerInterval === null  && !testFinished) {
        startTime = Date.now();
        timerInterval = setInterval(runTimer, 10);
    }
}

function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
}

// ============================================================
// WPM: (Total Characters / 5) / (Total Seconds / 60)
// ============================================================
function calculateWpm(characters, hundredths) {
    const seconds = hundredths / 100;
    if (seconds < 1) return 0; // avoid huge, meaningless numbers in the first second
    return Math.round((characters / 5) / (seconds / 60));
}

function updateLiveWpm() {
    wpmDisplay.textContent = calculateWpm(countMatchingCharacters(testArea.value), elapsedHundredths);
}

// ============================================================
// VISUAL FEEDBACK: border colour of .test-wrapper
// ============================================================

// state is one of: "idle" (grey), "typing" (blue), "error" (orange/red), "complete" (green).
// The matching colours live in style.css as .is-typing, .is-error, .is-complete.
function setBorderState(state) {
    testWrapper.classList.remove("is-typing", "is-error", "is-complete");
    if (state !== "idle") {
        testWrapper.classList.add("is-" + state);
    }
}

// ============================================================
// PROGRESS BAR
// ============================================================

// Count how many characters at the START of the input match the origin text.
// Example: origin "hello", typed "helxo" -> 3 (h, e, l match, then x breaks the streak).
function countMatchingCharacters(typed) {
    let matched = 0;
    while (matched < typed.length && typed[matched] === originText[matched]) {
        matched++;
    }
    return matched;
}

// Fill the bar according to the percentage of the text completed correctly.
function updateProgressBar(typed) {
    // Percentage = correctly matched characters / total characters in the paragraph.
    const percent = Math.round((countMatchingCharacters(typed) / originText.length) * 100);

    progressFill.style.width = percent + "%";             // the fill grows from 0% to 100% (CSS animates it)
    progressLabel.textContent = percent + "%";            // numeric label next to the bar
    progressTrack.setAttribute("aria-valuenow", percent); // keep screen readers in sync
}

// ============================================================
// LOCAL STORAGE: save and load the top three scores
// ============================================================
// localStorage can only store STRINGS, so:
//   - JSON.stringify() turns our array of score objects into a string before saving
//   - JSON.parse()     turns that string back into an array of objects when loading

// Read the saved scores. Returns an array (empty if nothing is saved yet).
function loadScores() {
    try {
        const savedText = localStorage.getItem(STORAGE_KEY); // returns null the very first time
        if (savedText === null) return [];

        const scores = JSON.parse(savedText); // string -> array of objects
        return Array.isArray(scores) ? scores : [];
    } catch (error) {
        // JSON.parse throws if the data is corrupted, and localStorage can be blocked
        // by privacy settings. In both cases we fall back to "no scores".
        console.warn("Could not read saved scores:", error);
        return [];
    }
}

// Add a new score, keep only the best three, and save them back to localStorage.
function saveScore(newScore) {
    const scores = loadScores();
    scores.push(newScore);

    // Sort best first: highest WPM wins; if WPM ties, the faster time wins.
    scores.sort((a, b) => b.wpm - a.wpm || a.time - b.time);

    const topScores = scores.slice(0, MAX_SCORES); // drop everything after 3rd place

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(topScores)); // array -> string, then save
    } catch (error) {
        console.warn("Could not save scores:", error);
    }
    return topScores;
}

// Draw the saved scores in the <ol id="high-scores"> list.
// Runs on page load (so scores survive a refresh) and after every finished test.
function renderScores() {
    const scores = loadScores();
    scoreList.innerHTML = "";

    if (scores.length === 0) {
        const emptyItem = document.createElement("li");
        emptyItem.textContent = "No scores yet. Finish a test to set one.";
        emptyItem.className = "empty";
        scoreList.appendChild(emptyItem);
        return;
    }

    scores.forEach(function (score) {
        const item = document.createElement("li");
        item.textContent = score.wpm + " WPM in " + formatTime(score.time) +
            " (" + score.errors + " errors, " + score.date + ")";
        scoreList.appendChild(item);
    });
}

// ============================================================
// TEXT RANDOMIZATION
// ============================================================

// Pick a random paragraph (different from the current one) and show it on the page.
function loadRandomText() {
    let newText;
    do {
        newText = textOptions[Math.floor(Math.random() * textOptions.length)];
    } while (newText === originText && textOptions.length > 1);

    originText = newText;
    originTextElement.textContent = originText;
}

// ============================================================
// INPUT CHECKING
// ============================================================

// Match the text entered with the provided text on the page:
function spellCheck() {
    if (testFinished) return;

    const typed = testArea.value;
    updateProgressBar(typed);

    if (typed === originText) {
        // Full, exact match: the test is complete.
        finishTest();
    } else if (originText.startsWith(typed)) {
        // Everything typed so far is correct.
        setBorderState("typing");
        wasCorrect = true;
    } else {
        // A typo. Count one mistake at the moment the input STOPS matching,
        // so holding down a key after a typo does not inflate the counter.
        setBorderState("error");
        if (wasCorrect) {
            errorCount++;
            errorDisplay.textContent = errorCount;
        }
        wasCorrect = false;
    }
}

function finishTest() {
    testFinished = true;
    stopTimer();
    setBorderState("complete");
    testArea.readOnly = true; // lock the box so the result cannot change

    // Show the final time and WPM using the full paragraph length.
    theTimer.innerHTML = formatTime(elapsedHundredths);
    const finalWpm = calculateWpm(originText.length, elapsedHundredths);
    wpmDisplay.textContent = finalWpm;

    // Save this run to localStorage and refresh the leaderboard.
    saveScore({
        wpm: finalWpm,
        time: elapsedHundredths,
        errors: errorCount,
        date: new Date().toLocaleDateString()
    });
    renderScores();
}

// ============================================================
// RESET
// ============================================================

// Reset everything:
function reset() {
    stopTimer();
    elapsedHundredths = 0;
    errorCount = 0;
    wasCorrect = true;
    testFinished = false;

    testArea.value = "";
    testArea.readOnly = false;
    theTimer.innerHTML = "00:00:00";
    wpmDisplay.textContent = "0";
    errorDisplay.textContent = "0";

    setBorderState("idle");   // back to grey
    loadRandomText();         // new random paragraph
    updateProgressBar("");    // empty the progress bar
    testArea.focus();
}

// ============================================================
// EVENT LISTENERS
// ============================================================

// Start the clock on the first real key press (ignore Shift, Ctrl, arrows, etc.).
testArea.addEventListener("keydown", function (event) {
    if (testFinished) return; // test is over: ignore further keystrokes until "Start over"
    
    if (event.key.length === 1 || event.key === "Backspace") {
        startTimer();
    }
});

// "input" fires after every change to the text, so we check the text there.
testArea.addEventListener("input", spellCheck);

// Block pasting so the test cannot be skipped.
testArea.addEventListener("paste", function (event) {
    event.preventDefault();
});

resetButton.addEventListener("click", reset);

clearScoresButton.addEventListener("click", function () {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
        console.warn("Could not clear scores:", error);
    }
    renderScores();
});

// ============================================================
// INITIAL PAGE LOAD
// ============================================================
loadRandomText();   // show a random paragraph right away
renderScores();     // show any scores saved from previous visits
updateProgressBar("");