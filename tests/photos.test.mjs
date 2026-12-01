import test, { describe } from "node:test";
import assert from "node:assert/strict";
import { buildSparkFilters, photoFromSparkPayload, resetPhotoState, resolvePhoto } from "../lib/photos.ts";
import { earthViews } from "../lib/earth.ts";

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("photo waterfall", { concurrency: 1 }, () => {
test("builds a Spark address filter from a foreclosure line", () => {
  const filters = buildSparkFilters("601 W Roy Road Wasilla, Alaska 99654");
  assert.equal(filters[0].includes("PostalCode eq '99654'"), true);
  assert.equal(filters[0].includes("StreetNumber eq '601'"), true);
  assert.equal(filters[0].includes("contains(StreetName,'Roy')"), true);
});

test("prefers the Spark primary photo", () => {
  const url = photoFromSparkPayload({
    value: [{
      UnparsedAddress: "601 W Roy Road",
      Media: [
        { MediaURL: "https://cdn.example/floor.jpg", Order: 0, ImageOf: "Floor Plan", MediaCategory: "Photo" },
        { MediaURL: "https://cdn.example/front.jpg", Order: 2, PreferredPhotoYN: true, MediaCategory: "Photo" },
      ],
    }],
  });
  assert.equal(url, "https://cdn.example/front.jpg");
});

test("stops at Spark when the listing has a photo", async () => {
  resetPhotoState();
  const previous = process.env.SPARK_ACCESS_TOKEN;
  process.env.SPARK_ACCESS_TOKEN = "test-token";
  delete process.env.SPARK_API_TOKEN;
  const calls = [];
  try {
    const photo = await resolvePhoto("601 W Roy Road Wasilla, Alaska 99654", {
      fetchImpl: async (url) => {
        calls.push(String(url));
        return jsonResponse({
          value: [{ Media: [{ MediaURL: "https://cdn.example/front.jpg", PreferredPhotoYN: true, MediaCategory: "Photo" }] }],
        });
      },
    });
    assert.equal(photo.source, "spark");
    assert.equal(photo.label, "Spark");
    assert.equal(calls.some((url) => url.includes("zillow")), false);
    assert.equal(calls.some((url) => url.includes("googleapis")), false);
  } finally {
    if (previous == null) delete process.env.SPARK_ACCESS_TOKEN;
    else process.env.SPARK_ACCESS_TOKEN = previous;
    resetPhotoState();
  }
});

test("uses Zillow when Spark has no photo, then Google Earth when Zillow is blocked", async () => {
  resetPhotoState();
  const previousSpark = process.env.SPARK_ACCESS_TOKEN;
  const previousMaps = process.env.Google_Maps_API;
  delete process.env.SPARK_ACCESS_TOKEN;
  delete process.env.SPARK_API_TOKEN;
  process.env.Google_Maps_API = "test-maps-key";
  try {
    const photo = await resolvePhoto("406 w 10th ave", {
      fetchImpl: async (url) => {
        const href = String(url);
        if (href.includes("zillowstatic.com")) {
          return jsonResponse({ results: [{ display: "406 W 10th Ave, Anchorage, AK", metaData: { zpid: 99, lat: 61.2, lng: -149.9, streetNumber: "406", zipCode: "99501" } }] });
        }
        if (href.includes("zillow.com")) return new Response("blocked", { status: 403 });
        if (href.includes("streetview/metadata")) return jsonResponse({ status: "ZERO_RESULTS" });
        throw new Error(`unexpected ${href}`);
      },
    });
    assert.equal(photo.source, "google-earth");
    assert.equal(photo.detail, "Satellite");
    assert.match(photo.imageUrl, /maptype=satellite/);
    assert.match(photo.imageUrl, /key=test-maps-key/);
    assert.equal(photo.point.lat, 61.2);
  } finally {
    if (previousSpark == null) delete process.env.SPARK_ACCESS_TOKEN;
    else process.env.SPARK_ACCESS_TOKEN = previousSpark;
    if (previousMaps == null) delete process.env.Google_Maps_API;
    else process.env.Google_Maps_API = previousMaps;
    resetPhotoState();
  }
});

test("uses Street View before the satellite map", async () => {
  resetPhotoState();
  const previous = process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.Google_Maps_API;
  delete process.env.SPARK_ACCESS_TOKEN;
  delete process.env.SPARK_API_TOKEN;
  process.env.GOOGLE_MAPS_API_KEY = "fallback-key";
  try {
    const photo = await resolvePhoto("1125 Karluk", {
      fetchImpl: async (url) => {
        const href = String(url);
        if (href.includes("zillow")) return jsonResponse({ results: [] });
        if (href.includes("streetview/metadata")) return jsonResponse({ status: "OK" });
        throw new Error(href);
      },
    });
    assert.equal(photo.source, "google-earth");
    assert.equal(photo.detail, "Street View");
    assert.match(photo.imageUrl, /streetview\?/);
  } finally {
    if (previous == null) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = previous;
    resetPhotoState();
  }
});

test("earth links stay usable when the maps key is unset", () => {
  const previous = process.env.Google_Maps_API;
  const fallback = process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.Google_Maps_API;
  delete process.env.GOOGLE_MAPS_API_KEY;
  const views = earthViews("601 W Roy Road, Wasilla, AK 99654");
  assert.equal(views.configured, false);
  assert.match(views.earth, /earth\.google\.com\/web\/search\//);
  assert.match(views.street, /layer=c/);
  assert.equal(views.embedStreet.includes("key="), false);
  if (previous == null) delete process.env.Google_Maps_API;
  else process.env.Google_Maps_API = previous;
  if (fallback == null) delete process.env.GOOGLE_MAPS_API_KEY;
  else process.env.GOOGLE_MAPS_API_KEY = fallback;
});
});
