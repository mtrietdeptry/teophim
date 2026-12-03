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

    return axios.get("https://strem.io" + args.type + "/" + imdbId + ".json", { timeout: 6000 })
        .then(function (metaRes) {
            const meta = metaRes.data.meta;
            if (!meta || !meta.name) return { streams: [] };
            const kw = (meta.aliases && meta.aliases.length > 0) ? meta.aliases[0] : meta.name;
            return axios.get("https://phimapi.com" + encodeURIComponent(kw) + "&limit=3", { timeout: 6000 })
                .then(function (sRes) {
                    const items = sRes.data.data.items || [];
                    if (items.length === 0) return { streams: [] };
                    return axios.get("https://phimapi.com" + items[0].slug, { timeout: 8000 })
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