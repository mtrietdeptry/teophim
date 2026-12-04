const { addonBuilder, serveHTTP } = require("stremio-addon-sdk");
const axios = require("axios");

const DOMAIN_KK = ["https:/", "phimapi.com"].join("/");
const DOMAIN_IMG = ["https:/", "phimimg.com"].join("/");
const DOMAIN_META = ["https:/", "v3-cinemeta.strem.io", "meta"].join("/");

const manifest = {
    id: "org.teophim.stremio.addon",
    version: "1.2.1",
    name: "TeoPhim Addon",
    description: "Kho phim Viet, Vietsub va Thuyet minh",
    resources: ["catalog", "meta", "stream"],
    types: ["movie", "series"],
    catalogs: [
        {
            type: "movie",
            id: "teophim_catalog",
            name: "TeoPhim",
            extra: [{ name: "search", isRequired: false }]
        }
    ],
    idPrefixes: ["tt", "teophim_"]
};

const builder = new addonBuilder(manifest);

builder.defineCatalogHandler(function (args) {
    const extra = args.extra || {};
    const url = extra.search
        ? DOMAIN_KK + "/v1/api/tim-kiem?keyword=" + encodeURIComponent(extra.search) + "&limit=20"
        : DOMAIN_KK + "/danh-sach/phim-moi-cap-nhat?page=1";

    return axios.get(url, { timeout: 8000 })
        .then(function (res) {
            const items = extra.search ? (res.data.data.items || []) : (res.data.items || []);
            const metas = items.map(function (item) {
                let poster = item.poster_url || item.thumb_url || "";
                if (poster && poster.indexOf("http") !== 0) {
                    poster = DOMAIN_IMG + "/" + poster.replace(/^\//, "");
                }
                return {
                    id: "teophim_" + item.slug,
                    type: "movie",
                    name: item.name,
                    poster: poster,
                    releaseInfo: item.year ? String(item.year) : ""
                };
            });
            return { metas: metas };
        })
        .catch(function () {
            return { metas: [] };
        });
});

builder.defineMetaHandler(function (args) {
    const slug = args.id.replace("teophim_", "");
    return axios.get(DOMAIN_KK + "/phim/" + slug, { timeout: 8000 })
        .then(function (res) {
            const movie = res.data.movie;
            if (!movie) return { meta: null };
            return {
                meta: {
                    id: args.id,
                    type: "movie",
                    name: movie.name,
                    poster: movie.poster_url || movie.thumb_url,
                    background: movie.thumb_url || movie.poster_url,
                    description: (movie.content || "").replace(/<[^>]*>?/gm, ""),
                    releaseInfo: movie.year ? String(movie.year) : ""
                }
            };
        })
        .catch(function () {
            return { meta: null };
        });
});

builder.defineStreamHandler(function (args) {
    if (args.id.indexOf("teophim_") === 0) {
        const slug = args.id.replace("teophim_", "");
      return axios.get(DOMAIN_KK + "/phim/" + slug, { timeout: 8000 })
            .then(function (res) {
                const episodes = res.data.episodes || [];
                const streams = [];
                episodes.forEach(function (sv) {
                    (sv.server_data || []).forEach(function (ep) {
                        if (ep.link_m3u8) {
                            streams.push({
                                name: "TeoPhim\n" + (sv.server_name || "Server"),
                                title: "Tap " + ep.name + " | " + (sv.server_name || ""),
                                url: ep.link_m3u8
                            });
                        }
                    });
                });
                return { streams: streams };
            })
            .catch(function () {
                return { streams: [] };
            });
    }

    const parts = args.id.split(":");
    const imdbId = parts[0];
    const episode = parts[2];

    return axios.get(DOMAIN_META + "/" + args.type + "/" + imdbId + ".json", { timeout: 6000 })
        .then(function (metaRes) {
            const meta = metaRes.data.meta;
            if (!meta || !meta.name) return { streams: [] };
            const kw = (meta.aliases && meta.aliases.length > 0) ? meta.aliases[0] : meta.name;
            return axios.get(DOMAIN_KK + "/v1/api/tim-kiem?keyword=" + encodeURIComponent(kw) + "&limit=3", { timeout: 6000 })
                .then(function (sRes) {
                    const items = sRes.data.data.items || [];
                    if (items.length === 0) return { streams: [] };
                    return axios.get(DOMAIN_KK + "/phim/" + items[0].slug, { timeout: 8000 })
                        .then(function (dRes) {
                            const episodes = dRes.data.episodes || [];
                            const streams = [];
                            episodes.forEach(function (sv) {
                                const list = sv.server_data || [];
                                const target = args.type === "movie"
                                    ? list[0]
                                    : list.find(function (e) {
                                        return parseInt(e.name.replace(/\D/g, "")) === parseInt(episode);
                                    });
                                if (target && target.link_m3u8) {
                                    streams.push({
                                        name: "TeoPhim\n" + (sv.server_name || "Server"),
                                        title: items[0].name + " - Tap " + target.name,
                                        url: target.link_m3u8
                                    });
                                }
                            });
                            return { streams: streams };
                        });
                });
        })
        .catch(function () {
            return { streams: [] };
        });
});

const port = process.env.PORT || 7000;
serveHTTP(builder.getInterface(), { port: port });
