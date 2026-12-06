const form = document.querySelector("#review-form");
const commentField = document.querySelector("#review-comment");
const count = document.querySelector("#review-count");
const submit = document.querySelector("#review-submit");
const submitStatus = document.querySelector("#review-submit-status");
const list = document.querySelector("#review-list");
const feedStatus = document.querySelector("#review-feed-status");
const more = document.querySelector("#review-more");
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

let nextCursor = null;
let activeLoad;

function reviewItem(review) {
  const item = document.createElement("li");
  const meta = document.createElement("div");
  const score = document.createElement("span");
  const stars = document.createElement("span");
  const date = document.createElement("time");
  const text = document.createElement("p");

  item.dataset.id = review.id;
  meta.className = "review-meta";
  score.className = "review-score";
  score.setAttribute("role", "img");
  score.setAttribute("aria-label", `${review.rating} out of 5 stars`);
  stars.setAttribute("aria-hidden", "true");
  stars.textContent = "★".repeat(review.rating) + "☆".repeat(5 - review.rating);
  score.append(stars);
  date.dateTime = review.createdAt;
  date.textContent = dateFormat.format(new Date(review.createdAt));
  text.textContent = review.comment;

  meta.append(score, date);
  item.append(meta, text);
  return item;
}

async function loadReviews(cursor = null) {
  activeLoad?.abort();
  const load = new AbortController();
  activeLoad = load;
  more.disabled = true;
  list.setAttribute("aria-busy", "true");
  feedStatus.textContent = "Loading reviews…";

  try {
    const query = cursor === null ? "" : `?before=${cursor}`;
    const response = await fetch(`/api/reviews${query}`, { signal: load.signal });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (load.signal.aborted) return;
    const items = data.reviews.map(reviewItem);

    if (cursor === null) list.replaceChildren(...items);
    else list.append(...items);
    nextCursor = data.nextCursor;
    more.textContent = "Show more reviews";
    more.hidden = nextCursor === null;
    feedStatus.textContent = list.children.length ? "" : "No reviews yet. Be the first to share yours!";
  } catch {
    if (load.signal.aborted) return;
    nextCursor = cursor;
    feedStatus.textContent = "Couldn’t load reviews. Please try again.";
    more.textContent = "Retry";
    more.hidden = false;
  } finally {
    if (activeLoad === load) {
      more.disabled = false;
      list.removeAttribute("aria-busy");
    }
  }
}

more.addEventListener("click", () => loadReviews(nextCursor));

function updateCount() {
  count.textContent = `${commentField.value.length} / ${commentField.maxLength}`;
}

commentField.addEventListener("input", () => {
  commentField.setCustomValidity("");
  updateCount();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submit.disabled) return;

  const comment = commentField.value.trim();
  if (!comment) {
    commentField.setCustomValidity("Write a short review before posting.");
    commentField.reportValidity();
    return;
  }

  const rating = Number(new FormData(form).get("rating"));
  form.querySelector("fieldset").disabled = true;
  commentField.readOnly = true;
  submit.disabled = true;
  submitStatus.classList.remove("is-error");
  submitStatus.textContent = "Posting your review…";

  try {
    const response = await fetch("/api/reviews/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating, comment }),
    });
    if (response.status === 429) throw new Error("Too many recent submissions. Wait a minute and try again.");
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.review) throw new Error(data?.error || "Couldn’t post your review. Please try again.");

    form.reset();
    updateCount();
    submitStatus.textContent = "Thanks! Your review is now public.";
    if (![...list.children].some((item) => item.dataset.id === String(data.review.id))) {
      list.prepend(reviewItem(data.review));
    }
    void loadReviews();
  } catch (error) {
    submitStatus.classList.add("is-error");
    submitStatus.textContent = error instanceof TypeError
      ? "Couldn’t reach AI Academy. Check your connection and try again."
      : error.message;
  } finally {
    form.querySelector("fieldset").disabled = false;
    commentField.readOnly = false;
    submit.disabled = false;
  }
});

submit.disabled = false;
updateCount();
void loadReviews();
