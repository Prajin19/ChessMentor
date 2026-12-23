package com.chessmentor.opening;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Makes the database match openings.json, so editing that file is all it takes to change a line. */
@Component
class OpeningLoader implements ApplicationRunner {

	private final JdbcClient jdbc;

	private final JsonMapper json;

	OpeningLoader(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	@Override
	@Transactional
	public void run(ApplicationArguments arguments) throws IOException {
		List<LineFile> lines;
		try (InputStream content = new ClassPathResource("openings/openings.json").getInputStream()) {
			lines = List.of(this.json.readValue(content, LineFile[].class));
		}
		this.jdbc.sql("UPDATE opening_lines SET published = FALSE").update();
		for (int position = 0; position < lines.size(); position++) {
			LineFile line = lines.get(position);
			this.jdbc.sql("""
					INSERT INTO opening_lines (slug, eco, name, side, idea, moves, reasons, position, published)
					VALUES (?, ?, ?, ?, ?, ?, CAST(? AS JSONB), ?, TRUE)
					ON CONFLICT (slug) DO UPDATE SET eco = excluded.eco, name = excluded.name, side = excluded.side,
						idea = excluded.idea, moves = excluded.moves, reasons = excluded.reasons,
						position = excluded.position, published = TRUE""")
				.params(line.slug(), line.eco(), line.name(), line.side(), line.idea(), line.moves(),
						line.reasons().toString(), position)
				.update();
		}
	}

	record LineFile(String slug, String eco, String name, String side, String idea, String moves, JsonNode reasons) {
	}

}
