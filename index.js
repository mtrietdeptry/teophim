title: items[0].name + "\nTập: " + targetEp.name + " | " + serverName,
                                url: targetEp.m3u8
                            });
                        }
                    }
                    if (streams.length > 0) break;
                }
            } catch (err) {}
        }

        // Tìm bổ sung trên KKPhim nếu chưa có link
        if (streams.length === 0) {
            for (const kw of keywords) {
                try {
                    const searchUrl = KKPHIM_API + "/v1/api/tim-kiem?keyword=" + encodeURIComponent(kw) + "&limit=5";
                    const searchRes = await axios.get(searchUrl, { timeout: 6000 });
                    const items = searchRes.data?.data?.items || [];
                    if (items.length > 0) {
                        const detailRes = await axios.get(KKPHIM_API + "/phim/" + items[0].slug, { timeout: 6000 });
                        const episodesData = detailRes.data?.episodes || [];
                        for (const server of episodesData) {
                            const serverName = server.server_name || "Server 2";
                            const serverItems = server.server_data || [];
                            const targetEp = type === "movie"
                                ? serverItems[0]
                                : serverItems.find(ep => parseInt(ep.name.replace(/\D/g, "")) === parseInt(episode));

                            if (targetEp && targetEp.link_m3u8) {
                                streams.push({
                                    name: "TeoPhim\n" + serverName,
                                    title: items[0].name + "\nTập: " + targetEp.name + " | " + serverName,
                                    url: targetEp.link_m3u8
                                });
                            }
                        }
                        if (streams.length > 0) break;
                    }
                } catch (err) {}
            }
        }

        return { streams };
    } catch (error) {
        console.error("Lỗi Stream:", error.message);
        return { streams: [] };
    }
});

const port = process.env.PORT || 7000;
serveHTTP(builder.getInterface(), { port });
