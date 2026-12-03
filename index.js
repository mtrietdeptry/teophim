const { addonBuilder, serveHTTP } = require("stremio-addon-sdk");
const axios = require("axios");

const API_BASE = "https://phimapi.com"; 

const manifest = {
    id: "org.teophim.stremio.addon",
    version: "1.0.0",
    name: "TeoPhim Addon",
    description: "Xem phim Vietsub & Thuyết minh từ nguồn TeoPhim",
    resources: ["stream"],
    types: ["movie", "series"],
    catalogs: [],
    idPrefixes: ["tt"]
};

const builder = new addonBuilder(manifest);

async function getMovieMeta(type, imdbId) {
    try {
        const res = await axios.get("https://strem.io" + type + "/" + imdbId + ".json");
        const meta = res.data.meta;
        return {
            name: meta.name,
            year: meta.year ? parseInt(meta.year) : null
        };
    } catch (e) {
        return null;
    }
}

builder.defineStreamHandler(async ({ type, id }) => {
    const [imdbId, season, episode] = id.split(":");
    const streams = [];

    try {
        const meta = await getMovieMeta(type, imdbId);
        if (!meta || !meta.name) return { streams: [] };

        const searchRes = await axios.get(`${API_BASE}/v1/api/tim-kiem`, {
            params: { keyword: meta.name, limit: 5 }
        });

        const items = searchRes.data?.data?.items || [];
        if (items.length === 0) return { streams: [] };

        const matchedMovie = items.find(item => item.year === meta.year) || items[0];

        const detailRes = await axios.get(`${API_BASE}/phim/${matchedMovie.slug}`);
        const episodesData = detailRes.data?.episodes || [];

        for (const server of episodesData) {
            const serverName = server.server_name || "Server Việt";
            const serverItems = server.server_data || [];

            let targetEp = null;
            if (type === "movie") {
                targetEp = serverItems[0];
            } else {
                targetEp = serverItems.find(ep => {
                    const epNum = parseInt(ep.name.replace(/\D/g, ""));
                    return epNum === parseInt(episode);
                });
            }

            if (targetEp && targetEp.link_m3u8) {
                streams.push({
                    name: `TeoPhim\n${serverName}`,
                    title: `${matchedMovie.name} (${matchedMovie.origin_name})\nTập: ${targetEp.name} | Nguồn: ${serverName}`,
                    url: targetEp.link_m3u8
                });
            }
        }

        return { streams };
    } catch (error) {
        console.error("Lỗi lấy nguồn TeoPhim:", error.message);
        return { streams: [] };
    }
});

const port = process.env.PORT || 7000;
serveHTTP(builder.getInterface(), { port });