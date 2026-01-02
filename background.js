// List of known keywords commonly found in tracking, advertising,
// analytics, and affiliate URLs.
// These are used to heuristically flag tracking-related redirects.
const TRACKER_KEYWORDS = [
    "doubleclick",
    "googlesyndication",
    "facebook",
    "adsystem",
    "adservice",
    "analytics",
    "tracking",
    "pixel",
    "affiliate",
    "utm_",
    "clickid"
];

// Listen for messages sent from content scripts
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

    // Only handle messages intended for link analysis
    if (msg.type !== "XRAY_ANALYZE_LINK") return;

    // Perform link analysis asynchronously
    analyzeLink(msg.url)
        // Send the analysis result back to the content script
        .then(sendResponse)
        // In case of any error, fall back to a safe default result
        .catch(() => sendResponse(defaultResult(msg.url)));

    // Return true to indicate we will respond asynchronously
    return true;
});

/**
 * Analyzes a given URL by following redirects (up to a limit),
 * checking for trackers, HTTPS safety, downloads, and calculating risk.
 */
async function analyzeLink(originalUrl) {

    // Store the full redirect path, starting with the original URL
    const path = [originalUrl];

    // Current URL being analyzed in the redirect chain
    let current = originalUrl;

    // Follow redirects manually, limited to 5 hops for safety/performance
    for (let i = 0; i < 5; i++) {

        // Perform a HEAD request to avoid downloading full content
        const res = await fetch(current, {
            method: "HEAD",
            redirect: "manual"
        });

        // Check if a redirect location header is present
        const location = res.headers.get("location");

        // If no redirect is found, stop following
        if (!location) break;

        // Resolve relative redirects into absolute URLs
        current = new URL(location, current).href;

        // Add the redirected URL to the path
        path.push(current);
    }

    // The final resolved URL after redirects
    const finalUrl = path[path.length - 1];

    // Number of redirects encountered
    const redirects = path.length - 1;

    // Detect if any URL in the path contains known tracker keywords
    const tracker = path.some(url =>
        TRACKER_KEYWORDS.some(k => url.toLowerCase().includes(k))
    );

    // Check if the final URL uses HTTPS
    const https = finalUrl.startsWith("https://");

    // Detect if the final URL points to a downloadable file
    const download = /\.(zip|exe|pdf|apk|dmg|msi|rar)$/i.test(finalUrl);

    // Calculate overall risk level based on collected signals
    const risk = calculateRisk(redirects, tracker, https, download);

    // Return structured analysis result
    return {
        from: originalUrl, // Original hovered link
        to: finalUrl, // Final destination after redirects
        redirects, // Number of redirects
        path, // Full redirect chain
        https, // HTTPS safety flag
        download, // Download detection flag
        tracker, // Tracker detection flag
        risk // Risk level: Low / Medium / High
    };
}

/**
 * Calculates a simple risk score based on link characteristics.
 */
function calculateRisk(redirects, tracker, https, download) {

    // Numerical risk score accumulator
    let score = 0;

    // Redirects increase uncertainty
    if (redirects > 0) score++;

    // Tracking URLs increase privacy risk
    if (tracker) score++;

    // Non-HTTPS links are less secure
    if (!https) score++;

    // Downloadable files may pose security risk
    if (download) score++;

    // Map score to human-readable risk level
    if (score <= 1) return "Low";
    if (score <= 3) return "Medium";
    return "High";
}

/**
 * Provides a safe fallback result when analysis fails.
 */
function defaultResult(url) {
    return {
        from: url, // Original URL
        to: url, // No redirect assumed
        redirects: 0, // No redirects
        path: [url], // Path contains only original URL
        https: url.startsWith("https://"), // HTTPS check
        download: false, // No download assumed
        tracker: false, // No tracker assumed
        risk: "Low" // Default safe risk level
    };
}