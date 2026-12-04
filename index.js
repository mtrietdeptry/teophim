const { addonBuilder, serveHTTP } = require("stremio-addon-sdk");
const axios = require("axios");

const DOMAIN_KK = ["https:/", "phimapi.com"].join("/");
const DOMAIN_IMG = ["https:/", "phimimg.com"].join("/");
const DOMAIN_META = ["https:/", "v3-cinemeta.strem.io", "meta"].join("/");

function fixImgUrl(url) {
    if (!url) return "";
    if (url.indexOf("http") === 0) return url;
    return DOMAIN_IMG + "/" + url.replace(/^\//, "");
}

const manifest = {
    id: "org.teophim.stremio.addon",
    version: "1.3.1",
    name: "TeoPhim Addon",
    description: "Kho phim Viet, Vietsub & Thuyet minh hoan chinh",
    resources: ["catalog", "meta", "stream"],
    types: ["movie", "series"],
    catalogs: [
        {
            type: "movie",
            id: "teophim_moi",
            name: "TeoPhim - Mới Cập Nhật",
            extra: [{ name: "search", isRequired: false }, { name: "skip", isRequired: false }]
        },
        {
            type: "movie",
            id: "teophim_viet",
            name: "TeoPhim - Phim Việt Nam",
            extra: [{ name: "skip", isRequired: false }]
        },
        {
            type: "movie",
            id: "teophim_le",
            name: "TeoPhim - Phim Lẻ",
            extra: [{ name: "skip", isRequired: false }]
        },
        {
            type: "series",
            id: "teophim_bo",
            name: "TeoPhim - Phim Bộ",
            extra: [{ name: "skip", isRequired: false }]
        },
        {
            type: "series",
            id: "teophim_hoathinh",
            name: "TeoPhim - Hoạt Hình & Anime",
            extra: [{ name: "skip", isRequired: false }]
        }
    ],
    idPrefixes: ["tt", "teophim_"]
};

const builder = new addonBuilder(manifest);

builder.defineCatalogHandler(function (args) {
    const extra = args.extra || {};
    const skip = parseInt(extra.skip) || 0;
    const page = Math.floor(skip / 10) + 1;

    let url = "";
    if (extra.search) {
        url = DOMAIN_KK + "/v1/api/tim-kiem?keyword=" + encodeURIComponent(extra.search) + "&limit=24";
    } else if (args.id === "teophim_viet") {
        url = DOMAIN_KK + "/v1/api/quoc-gia/viet-nam?page=" + page + "&limit=20";
    } else if (args.id === "teophim_le") {
        url = DOMAIN_KK + "/v1/api/danh-sach/phim-le?page=" + page + "&limit=20";
    } else if (args.id === "teophim_bo") {
        url = DOMAIN_KK + "/v1/api/danh-sach/phim-bo?page=" + page + "&limit=20";
    } else if (args.id === "teophim_hoathinh") {
        url = DOMAIN_KK + "/v1/api/danh-sach/hoat-hinh?page=" + page + "&limit=20";
    } else {
        url = DOMAIN_KK + "/danh-sach/phim-moi-cap-nhat?page=" + page;
    }

    return axios.get(url, { timeout: 8000 })
        .then(function (res) {
            const items = res.data?.data?.items || res.data?.items || [];
            const metas = items.map(function (item) {
                return {
                    id: "teophim_" + item.slug,
                    type: args.type,
                    name: item.name,
                    poster: fixImgUrl(item.poster_url || item.thumb_url),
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
            const movie = res.data?.movie;
            const episodes = res.data?.episodes || [];
            if (!movie) return { meta: null };

            const videos = [];
            if (args.type === "series" && episodes.length > 0) {
                const serverData = episodes[0].server_data || [];
                serverData.forEach(function (ep, idx) {
                    const epNum = parseInt(ep.name.replace(/\D/g, "")) || (idx + 1);
                    videos.push({
                        id: "teophim_" + slug + ":" + epNum,
                        title: "Tập " + ep.name,
                        season: 1,
                        episode: epNum,
                        released: new Date().toISOString()
                    });
                });
            }

            return {
                meta: {
                    id: args.id,
                    type: args.type,
                    name: movie.name,
                    poster: fixImgUrl(movie.poster_url || movie.thumb_url),
                    background: fixImgUrl(movie.thumb_url || movie.poster_url),
                    description: (movie.content || "").replace(/<[^>]*>?/gm, ""),
                    releaseInfo: movie.year ? String(movie.year) : "",
                    videos: videos.length > 0 ? videos : undefined
                }
            };
        })
        .catch(function () {
            return { meta: null };
        });
});

builder.defineStreamHandler(function (args) {
    if (args.id.indexOf("teophim_") === 0) {
        const raw = args.id.replace("teophim_", "");
        const splitParts = raw.split(":");
        const slug = splitParts[0];
        const targetEpNum = splitParts[1] ? parseInt(splitParts[1]) : null;

        return axios.get(DOMAIN_KK + "/phim/" + slug, { timeout: 8000 })
            .then(function (res) {
                const episodes = res.data?.episodes || [];
                const streams = [];
                episodes.forEach(function (sv) {
                    const list = sv.server_data || [];
                    list.forEach(function (ep, idx) {
                        const epNum = parseInt(ep.name.replace(/\D/g, "")) || (idx + 1);
                        if (!targetEpNum || epNum === targetEpNum) {
                            if (ep.link_m3u8) {
                                streams.push({
                                    name: "TeoPhim\n" + (sv.server_name || "Server"),
                                    title: "Tập " + ep.name + " | " + (sv.server_name || ""),
                                    url: ep.link_m3u8
                                });
                            }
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
            const meta = metaRes.data?.meta;
            if (!meta || !meta.name) return { streams: [] };
            const kw = (meta.aliases && meta.aliases.length > 0) ? meta.aliases[0] : meta.name;
            return axios.get(DOMAIN_KK + "/v1/api/tim-kiem?keyword=" + encodeURIComponent(kw) + "&limit=3", { timeout: 6000 })
                .then(function (sRes) {
                    const items = sRes.data?.data?.items || [];
                    if (items.length === 0) return { streams: [] };
                    return axios.get(DOMAIN_KK + "/phim/" + items[0].slug, { timeout: 8000 })
                        .then(function (dRes) {
                            const episodes = dRes.data?.episodes || [];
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
                                        title: items[0].name + " - Tập " + target.name,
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
