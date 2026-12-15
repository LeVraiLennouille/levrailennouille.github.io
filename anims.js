(function () {
    "use strict";

    const SELECTORS = [
        ".Card",
        ".ProjectCard",
        ".BlogCard",
        ".RelatedCard",
        ".FolderCard",
        ".BudgetCard",
        ".TimelineItem",
        ".Anchor",
        ".SectionHeader",
        ".Part",
        ".Column",
        ".ProjectBloc",
        ".CompItem",
        ".Highlight",
        ".DemoBox",
        ".SourceGroup",
        ".CallToAction",
        ".DesignedCTA",
        ".Me",
        ".Merge"
    ].join(", ");

    const CONFIG = {
        opacity: 0,
        y: 24,
        duration: 0.6,
        ease: "power2.out",
        start: "top 85%"
    };

    function initPepiteSteps() {
        const list = document.querySelector(".PepiteSteps");
        if (!list) return;

        const tl = gsap.timeline({
            defaults: {ease: "power2.out"},
            scrollTrigger: {trigger: list, start: "top 82%", once: true}
        });

        gsap.utils.toArray(list.children).forEach(function (step, i) {
            const at = i * 0.4;

            tl.from(step, {
                borderTopColor: "rgba(0, 0, 0, 0)",
                borderLeftColor: "rgba(0, 0, 0, 0)",
                duration: 0.6,
                clearProps: "borderTopColor,borderLeftColor"
            }, at);

            tl.fromTo(step, {"--Dot": 0}, {"--Dot": 1, duration: 0.55, ease: "back.out(2.6)"}, at + 0.1);

            tl.from(gsap.utils.toArray(step.children), {
                opacity: 0,
                y: 16,
                duration: 0.55,
                stagger: 0.08,
                clearProps: "opacity,transform"
            }, at + 0.2);
        });
    }

    function initRevealAnimations() {
        if (typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") {
            console.warn("[anims.js] GSAP ou ScrollTrigger introuvable — animations désactivées.");
            return;
        }

        gsap.registerPlugin(ScrollTrigger);

        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (prefersReducedMotion) {
            return;
        }

        const blocks = gsap.utils.toArray(SELECTORS).filter(function (block) {
            return !block.closest(".Marquee");
        });

        blocks.forEach(function (block) {
            gsap.from(block, {
                opacity: CONFIG.opacity,
                y: CONFIG.y,
                duration: CONFIG.duration,
                ease: CONFIG.ease,
                clearProps: "opacity,transform",
                scrollTrigger: {
                    trigger: block,
                    start: CONFIG.start
                }
            });
        });

        initPepiteSteps();

        window.addEventListener("load", function () {
            ScrollTrigger.refresh();
        });
    }

    document.addEventListener("DOMContentLoaded", initRevealAnimations);
})();