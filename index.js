serverItems.forEach(function (ep) {
                    if (ep.link_m3u8) {
                        streams.push({
                            name: "TeoPhim\n" + serverName,
                            title: "Tap " + ep.name + " | " + serverName,
                            url: ep.link_m3u8
                        });
                    }
                });
            } else {
                const targetEp = type === "movie"
                    ? serverItems[0]
                    : serverItems.find(function (ep) {
                        return parseInt(ep.name.replace(/\D/g, "")) === parseInt(episode);
                    });
                if (targetEp && targetEp.link_m3u8) {
                    streams.push({
                        name: "TeoPhim\n" + serverName,
                        title: "Tap " + targetEp.name + " | " + serverName,
                        url: targetEp.link_m3u8
                    });
                }
            }
        });
        return { streams: streams };
    }).catch(function () {
        return { streams: [] };
    });
}

let slug_is_direct = false;

builder.defineStreamHandler(function (args) {
    if (args.id.startsWith("teophim_")) {
        slug_is_direct = true;
        const slug = args.id.replace("teophim_", "");
        return getStreamsBySlug(slug, args.type, null);
    }

    slug_is_direct = false;
    const parts = args.id.split(":");
    const imdbId = parts[0];
    const episode = parts[2];

    return axios.get(CINEMETA + "/" + args.type + "/" + imdbId + ".json", { timeout: 6000 })
        .then(function (metaRes) {
            const meta = metaRes.data?.meta;
            if (!meta || !meta.name) return { streams: [] };
            const kw = (meta.aliases && meta.aliases.length > 0) ? meta.aliases[0] : meta.name;
            return axios.get(KKPHIM + "/v1/api/tim-kiem?keyword=" + encodeURIComponent(kw) + "&limit=3", { timeout: 6000 })
                .then(function (searchRes) {
                    const items = searchRes.data?.data?.items || [];
                    if (items.length === 0) return { streams: [] };
                    return getStreamsBySlug(items[0].slug, args.type, episode);
                });
        })
        .catch(function () {
            return { streams: [] };
        });
});

const port = process.env.PORT || 7000;
serveHTTP(builder.getInterface(), { port: port });
