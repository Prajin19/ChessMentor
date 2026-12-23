package com.chessmentor.common;

import java.time.Duration;
import java.util.Arrays;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Serves the built frontend, so production is one app on one address. During development
 * there are no built files here, and Vite serves the frontend instead.
 */
@Configuration(proxyBeanMethods = false)
class FrontendConfig implements WebMvcConfigurer {

	private final String[] assets;

	FrontendConfig(@Value("${spring.web.resources.static-locations:classpath:/static/}") String[] locations) {
		this.assets = Arrays.stream(locations).map((location) -> location + "assets/").toArray(String[]::new);
	}

	/** Every build gives changed files new names, so browsers can keep them for good. */
	@Override
	public void addResourceHandlers(ResourceHandlerRegistry registry) {
		registry.addResourceHandler("/assets/**")
			.addResourceLocations(this.assets)
			.setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
	}

	@Controller
	static class Pages {

		/** Addresses such as /lessons/check belong to the frontend, which picks the page. */
		@GetMapping({ "/{page:(?!api$|assets$)[^.]+}", "/{section:(?!api$|assets$)[^.]+}/{page:[^.]+}" })
		String page() {
			return "forward:/index.html";
		}

	}

}
