const { addonBuilder, serveHTTP } = require("stremio-addon-sdk");
const axios = require("axios");

const manifest = {
    id: "org.teophim.stremio.addon",
    version: "1.1.0",
    name: "TeoPhim Addon",
    description: "Xem phim Việt, Vietsub & Thuyết minh từ nguồn TeoPhim",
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
            aliases: meta.aliases || [],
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

        // Tạo danh sách từ khóa tìm kiếm (bao gồm cả tên chính và tên phụ tiếng Việt nếu có)
        const keywords = [meta.name, ...meta.aliases].slice(0, 3);
        let matchedMovie = null;

        for (const kw of keywords) {
            const searchRes = await axios.get("https://nguonc.com", {
                params: { keyword: kw }
            });
            const items = searchRes.data?.items || [];
            if (items.length > 0) {
                matchedMovie = items[0];
                break;
            }
        }

        if (!matchedMovie) return { streams: [] };

        // Lấy chi tiết phim và link phát m3u8 từ NguonC (nguồn của TeoPhim)
        const detailRes = await axios.get("https://nguonc.com" + matchedMovie.slug);
        const episodesData = detailRes.data?.movie?.episodes || [];

        for (const server of episodesData) {
            const serverName = server.server_name || "TeoPhim Server";
            const serverItems = server.items || [];

            let targetEp = null;
            if (type === "movie") {
                targetEp = serverItems[0];
            } else {
                targetEp = serverItems.find(ep => {
                    const epNum = parseInt(ep.name.replace(/\D/g, ""));
                    return epNum === parseInt(episode);
                });
            }

            if (targetEp && targetEp.m3u8) {
                streams.push({
                    name: "TeoPhim\n" + serverName,
                    title: matchedMovie.name + " (" + matchedMovie.original_name + ")\nTập: " + targetEp.name + " | " + serverName,
                    url: targetEp.m3u8
                });
            }
        }

        return { streams };
    } catch (error) {
        console.error("Lỗi TeoPhim:", error.message);
        return { streams: [] };
    }
});

const port = process.env.PORT || 7000;
serveHTTP(builder.getInterface(), { port });
