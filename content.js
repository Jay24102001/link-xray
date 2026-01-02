// Reference to the currently visible tooltip DOM element
let tooltip = null;

// Reference to the <a> element currently being hovered
let activeLink = null;

// Flag indicating whether the tooltip is pinned (locked)
let pinned = false;


/* =========================================================
   Mouse Hover Handling (Preview Mode)
   ========================================================= */

// Listen for mouse hover events on the document
document.addEventListener(
    "mouseover",
    e => {
        // If tooltip is pinned, ignore hover interactions
        if (pinned) return;

        // Find the closest anchor (<a>) element under the cursor
        const link = e.target.closest("a");

        // Ignore if no valid link or link has no href
        if (!link || !link.href) return;

        // Ignore if hovering the same link again
        if (link === activeLink) return;

        // Set this link as the active link
        activeLink = link;

        // Show the tooltip immediately with a loading placeholder
        showTooltip(e.pageX, e.pageY, "Loading…");

        // Ask the background service worker to analyze the link
        chrome.runtime.sendMessage({ type: "XRAY_ANALYZE_LINK", url: link.href },
            data => {
                // Render the result only if:
                // - Data is returned
                // - Tooltip still exists
                // - User is still on the same link
                if (data && tooltip && activeLink === link) {
                    render(data);
                }
            }
        );
    },
    true // Capture phase ensures early interception
);


/* =========================================================
   Mouse Leave Handling (Auto-Close for Preview Mode)
   ========================================================= */

document.addEventListener(
    "mouseout",
    e => {
        // Do not auto-close if pinned or tooltip is inactive
        if (pinned || !tooltip || !activeLink) return;

        // Element the mouse moved into
        const to = e.relatedTarget;

        // Ignore invalid transitions
        if (!to) return;

        // Ignore if mouse is still inside the same link
        if (activeLink.contains(to)) return;

        // Ignore if mouse moved into the tooltip itself
        if (tooltip.contains(to)) return;

        // Otherwise, close the tooltip
        closeTooltip();
    },
    true
);


/* =========================================================
   Click Outside Handling (Close When Pinned)
   ========================================================= */

// Close pinned tooltip when clicking anywhere outside it
document.addEventListener("mousedown", e => {
    // Only act when tooltip exists and is pinned
    if (!tooltip || !pinned) return;

    // Ignore clicks inside the tooltip
    if (tooltip.contains(e.target)) return;

    // Close tooltip on outside click
    closeTooltip();
});


/* =========================================================
   Tooltip Creation
   ========================================================= */

// Create and display the tooltip at a given screen position
function showTooltip(x, y, text) {

    // Prevent tooltip recreation (critical for async safety)
    if (tooltip) return;

    // Create tooltip container
    tooltip = document.createElement("div");
    tooltip.id = "link-xray-tooltip";

    // Position tooltip slightly offset from cursor
    tooltip.style.left = x + 12 + "px";
    tooltip.style.top = y + 12 + "px";

    // Initial placeholder text
    tooltip.textContent = text;

    // Attach tooltip to document
    document.body.appendChild(tooltip);
}


/* =========================================================
   Tooltip Rendering
   ========================================================= */

// Render analyzed link data inside the tooltip
function render(d) {
    tooltip.innerHTML = `
        <div class="title pin">
            Link X-Ray
            <span class="pin-indicator">${pinned ? "📌" : "📍"}</span>
        </div>

        <div class="label">From</div>
        <pre class="url">${d.from}</pre>

        <div class="label">To</div>
        <pre class="url">${d.to}</pre>

        <div class="label">Redirects</div>
        <div class="value">${d.redirects}</div>

        ${
            d.redirects === 0
                ? `
                    <div class="label">Final URL</div>
                    <pre class="url">${d.to}</pre>
                  `
                : `
                    <div class="label">Redirect Path</div>
                    ${d.path.map(u => `<pre class="url">${u}</pre>`).join("")}
                  `
        }

        <div class="actions">
            <button data-copy="url">Copy URL</button>
            <button data-copy="path">Copy Path</button>
        </div>

        <div class="label">HTTPS</div>
        <div class="value">${d.https ? "Yes" : "No"}</div>

        <div class="label">Download</div>
        <div class="value">${d.download ? "Yes" : "No"}</div>

        <div class="label">Tracker</div>
        <div class="value">${d.tracker ? "Yes" : "No"}</div>

        <div class="risk ${d.risk.toLowerCase()}">${d.risk}</div>
    `;

    /* -------------------------
       Pin / Unpin Handler
       ------------------------- */

    // Toggle pinned state when clicking the header
    tooltip.querySelector(".pin").onclick = () => {
        pinned = !pinned;
        render(d); // Re-render to update pin icon
    };

    /* -------------------------
       Copy-to-Clipboard Buttons
       ------------------------- */

    tooltip.querySelectorAll("[data-copy]").forEach(btn => {
        btn.onclick = () => {
            const type = btn.dataset.copy;

            // Decide what content to copy
            const text =
                type === "url"
                    ? d.to
                    : d.path.join("\n");

            // Copy text to clipboard
            navigator.clipboard.writeText(text);

            // Provide user feedback
            btn.textContent = "Copied ✓";

            // Restore original button text after delay
            setTimeout(() => {
                btn.textContent =
                    type === "url" ? "Copy URL" : "Copy Path";
            }, 900);
        };
    });
}


/* =========================================================
   Tooltip Cleanup
   ========================================================= */

// Remove tooltip and reset all related state
function closeTooltip() {
    if (tooltip) tooltip.remove(); // Remove tooltip from DOM
    tooltip = null;                // Clear tooltip reference
    activeLink = null;             // Clear active link
    pinned = false;                // Reset pinned state
}