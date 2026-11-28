const MODEL = "gemini-3.8-flash";

const $ = (id) => document.getElementById(id);

let topic = "";
let questions = [];
let currentQuestion = 0;
let answers = [];

function showScreen(name) {
    for (const screen of ["input", "loading", "quiz", "result"]) {
        const element = $(`screen-${screen}`);
        if (element) {
            element.dataset.active = String(screen === name);
        }
    }
}

function showError(message) {
    alert(message);
}

async function fetchQuiz(apiKey, quizTopic, difficulty, count) {
    const prompt = `Generate a ${difficulty.toLowerCase()} quiz about "${quizTopic}".
Create exactly ${count} questions.
Return only valid JSON in this exact shape:
{
  "questions": [
    {
      "question": "Question text",
      "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
      "answer": "Option 1"
    }
  ]
}
Every question must have exactly four options, and answer must exactly match one option.`;

    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: "application/json" }
            })
        }
    );

    if (!response.ok) {
        const details = await response.text();
        throw new Error(`HTTP ${response.status}: ${details}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
        throw new Error("The model returned an empty response.");
    }

    const parsed = JSON.parse(text.replace(/```(?:json)?|```/gi, "").trim());
    const list = parsed.questions;

    if (!Array.isArray(list) || list.length === 0) {
        throw new Error("No questions were returned.");
    }

    return list.filter((item) =>
        item &&
        typeof item.question === "string" &&
        Array.isArray(item.options) &&
        item.options.length === 4 &&
        item.options.includes(item.answer)
    );
}

$("quizForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const apiKey = $("apiKeyInput").value.trim();
    const quizTopic = $("topicInput").value.trim();
    const difficulty = $("difficultyInput").value;
    const count = Number($("countInput").value);

    if (!apiKey || !quizTopic) {
        showError("Please fill in all required fields.");
        return;
    }

    topic = quizTopic;
    showScreen("loading");

    try {
        questions = await fetchQuiz(apiKey, quizTopic, difficulty, count);
        if (questions.length === 0) {
            throw new Error("The model did not return a valid quiz.");
        }

        currentQuestion = 0;
        answers = new Array(questions.length).fill(null);
        showScreen("quiz");
        showQuestion();
    } catch (error) {
        console.error(error);
        showScreen("input");
        showError(error.message);
    }
});

function showQuestion() {
    const question = questions[currentQuestion];
    const total = questions.length;
    const letters = ["A", "B", "C", "D"];
    const container = $("optionContainer");
    const nextButton = $("nextBtn");

    $("quizTopicLabel").textContent = topic;
    $("quizProgress").textContent = `Question ${currentQuestion + 1} of ${total}`;
    $("progressBarFill").style.width =
        `${((currentQuestion + 1) / total) * 100}%`;
    $("questionText").textContent = question.question;

    container.replaceChildren();

    nextButton.disabled = answers[currentQuestion] === null;
    nextButton.textContent =
        currentQuestion === total - 1 ? "See Result" : "Next";
    $("previousBtn").disabled = currentQuestion === 0;

    question.options.forEach((text, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "option";
        button.dataset.selected =
            String(answers[currentQuestion] === index);
        button.innerHTML =
            `<strong>${letters[index]}.</strong> ${escapeHtml(text)}`;

        button.addEventListener("click", () => {
            answers[currentQuestion] = index;
            [...container.children].forEach((option, optionIndex) => {
                option.dataset.selected =
                    String(optionIndex === index);
            });
            nextButton.disabled = false;
        });

        container.appendChild(button);
    });
}

function escapeHtml(value) {
    const element = document.createElement("div");
    element.textContent = value;
    return element.innerHTML;
}

$("previousBtn").addEventListener("click", () => {
    if (currentQuestion > 0) {
        currentQuestion--;
        showQuestion();
    }
});

$("nextBtn").addEventListener("click", () => {
    if (answers[currentQuestion] === null) {
        return;
    }

    if (currentQuestion < questions.length - 1) {
        currentQuestion++;
        showQuestion();
    } else {
        showResult();
    }
});

function showResult() {
    let score = 0;
    const review = $("resultReview");
    review.replaceChildren();

    questions.forEach((question, index) => {
        const picked = question.options[answers[index]];
        const correct = picked === question.answer;
        if (correct) {
            score++;
        }

        const item = document.createElement("div");
        item.className = `review-item ${correct ? "is-correct" : ""}`;
        item.innerHTML =
            `<p><strong>${index + 1}. ${escapeHtml(question.question)}</strong></p>
             <p>Your answer: ${escapeHtml(picked ?? "No answer")}</p>
             ${correct ? "" : `<p>Correct answer: ${escapeHtml(question.answer)}</p>`}`;
        review.appendChild(item);
    });

    $("resultScore").textContent =
        `You scored ${score} out of ${questions.length}`;
    showScreen("result");
}

$("restartBtn").addEventListener("click", () => {
    questions = [];
    currentQuestion = 0;
    answers = [];
    $("topicInput").value = "";
    showScreen("input");
});
