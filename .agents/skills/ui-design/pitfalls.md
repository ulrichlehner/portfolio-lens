# UI pitfalls

Mistakes that are easy to make and easy to miss in review. Each one happened in a real project, most of them more than once. Each one has the symptom and the fix. Most examples are for the web; the idea behind them usually holds on other platforms too.

**How to use it.** Before you build, read the sections for the parts you touch. Before you report, run the same parts of the [pitfall check](checklist.md#pitfall-check-by-part).

| You touch | Read |
| :--- | :--- |
| Any styles or layout | [Layout](#layout), [Shared styles](#shared-styles) |
| A header, menu, dialog, toast or anything fixed | [Fixed bars and overlays](#fixed-bars-and-overlays) |
| An animation, transition or loading state | [Motion](#motion), [Page loads and scroll position](#page-loads-and-scroll-position) |
| Colours or a theme | [Accessibility and contrast](#accessibility-and-contrast), [Themes](#themes) |
| Buttons, forms, sliders, tabs | [Controls and forms](#controls-and-forms) |
| Text, tables, charts | [Text, tables and data](#text-tables-and-data) |
| Photos, icons, video | [Media](#media) |
| Page titles, URLs, share previews, analytics | [Search, sharing and URLs](#search-sharing-and-urls) |
| Dependencies, build, deploy | [Builds and deploys](#builds-and-deploys) |
| The same defect for the second time | [When a fix does not hold](#when-a-fix-does-not-hold) |

## Accessibility and contrast

- **One accent colour for everything.** A bright brand colour can pass 3:1 as a border or focus ring but fail 4.5:1 as text, or as a fill under white text. Split it into tokens by role: non-text, text, and fill under text.
- **Page scanners do not check hover and focus states.** A hover colour that fails contrast passes every automated page scan. Keep state colours in tokens, and check every token pair in every theme with a script.
- **Translucent focus rings** fail 3:1 on light surfaces. Use a solid ring with a gap: an inner ring in the surface colour, an outer ring in the accent.
- **Forced-colours mode** (Windows high-contrast themes) removes shadows and backgrounds. A focus ring drawn as a shadow after `outline: none` disappears. Use `outline: 2px solid transparent` instead, and add a forced-colours rule for custom switches and pressed states.
- **Quiet icons still need 3:1** against their surface, also when idle.
- **Content that fades in on scroll hides from the scanner.** Elements that are still invisible (`opacity: 0`) are skipped or reported with wrong contrast. Scan with every animation finished and transitions turned off, in every theme, at phone and desktop width.
- **`aria-hidden` to silence a scanner** hides the content from screen readers too. Fix the cause instead.
- **A status message in a hidden container** is often not announced by screen readers. Keep one live region (`aria-live`) that is always in the page and visually hidden, and write the message into it.
- **Language of parts.** Put the `lang` attribute on the foreign-language element only, not on a wrapper that also holds text in the page language.
- **A catch-all focus style beats a component's own ring**, or the other way round, because of specificity or order. Tab through every kind of control after a change to either.
- **`overflow: hidden` or `clip` cuts off focus rings**, shadows, badges and tooltips of the children. Leave room with padding, or clip a layer behind the content.
- **Lower opacity on text** lowers its contrast below the token's checked value. Use a quieter text token instead.
- **A control's name differs from what it shows.** An `aria-label` "Cart" on a button that shows "Cart 3" hides the count. Name controls by their visible content; add hidden words where it is not enough.
- **`aria-current="page"` on a section link** claims the link leads to the page being read. Use `"page"` on that exact page and `"true"` on pages inside the section.
- **Scanning only the home page.** Each page layout has its own bugs. Scan one page of every layout. Spend 10 minutes with a real screen reader too.

## Layout

- **Horizontal scroll caused by content.** A long URL or word that cannot wrap makes the whole page wider than the screen; in a grid, a `1fr` column grows to fit it. Use `overflow-wrap: anywhere` on inline code and tags, `minmax(0, 1fr)` for text columns, and let wide tables and code blocks scroll in their own box. `overflow-x: hidden` on the body only hides the symptom, and it breaks sticky elements.
- **Layout shift when web fonts load.** The fallback font has other letter widths, so text rewraps when the web font arrives. Declare fallback faces whose metrics match the web font (`size-adjust`, `ascent-override`, `descent-override`, `line-gap-override`), one per weight range in use, and measure them in the browser. Keep `font-display: swap`.
- **Fonts flash on every reload in development** when the dev server sends `Cache-Control: no-cache`. That is a dev-server setting, not a bug in the site. Fix the header in dev; do not change the site's CSS.
- **A partial token set drifts.** With tokens for colour only, sizes and spacing get typed by hand. Soon there are dozens of slightly different values, and a breakpoint in CSS that is 1 px off the one in script. Keep breakpoints in one source, and check that CSS and script agree.
- **Stylesheets outside the token pipeline** (for example a separate stylesheet for docs or email) miss token changes. List them in the design brief, and update them when a primitive changes.
- **One spacing value everywhere.** Every margin is 16 px, so a heading floats halfway between two blocks and a card's padding equals the gap between cards. Nothing groups. Pick values by relation (ux.md section 5), not by habit.
- **Margins that add up in boxes.** A paragraph's margin adds to its box's padding (a box with padding does not collapse it), so cards look bottom-heavy. Reset the first and last child's margin, or use `gap`.
- **Large fixed gaps around every image or block** look like empty bands in long text and on a phone. Scale breaks with the text size.
- **Checked at 375 px and desktop, broken in between.** Fixed-width breakouts, negative margins and centred menus overflow or collide at 600 to 1100 px and in phone landscape. Test in-between widths, and one pixel on each side of every breakpoint. Size breakouts with `min(<target>, 100vw - 2 * <gutter>)`.
- **`100vw` includes the scrollbar**, so bars and full-width bands shift by half its width or cause sideways scroll. Use `100%` of a full-width parent.
- **Animated elements that start off to the side** make the page scroll sideways before they arrive. Clip them on their section or on `main` with `overflow-x: clip`, which does not break sticky elements.
- **`repeat(auto-fit, minmax(0, 1fr))` is invalid** and the browser drops the line. An automatic grid needs a definite minimum: `minmax(min(16rem, 100%), 1fr)`.
- **Pages with their own container width or gutter.** The left edge jumps from page to page. All pages share one container and one gutter token; page titles start at the same height.
- **Things that almost line up.** Rows, rules, header and buttons each follow their own edge. Pick one alignment line per card and per page; put markers and chevrons in the gutter. In a group, boxes share one height, and rows of cards align with each other (`subgrid`).
- **A lone last item.** Three cards in two columns, or four in three, leave an orphan. Choose column counts that divide the number of items, or let the last one span.
- **A headline that breaks inside a word on a phone.** Capitals are about a quarter wider than mixed case. Measure the longest real word at 320 px, size the headline to its container, and break words only as the last resort. Keep numbers and their units together with a non-breaking space.
- **Fluid text that ignores zoom.** A size in `vw` alone does not grow when the reader zooms, and a `clamp()` with only `vw` in the middle does not grow until it reaches its smallest value. Always add a `rem` part (`1.3rem + 1.8vw`).
- **Font sizes in `px` ignore the reader's setting.** Someone who sets a larger font size in the browser still gets small text. A `px` size on `html` does the same to the whole page, even when every other size is in `rem`. Use `rem` everywhere and leave the root alone.
- **Fluid text in a narrow column.** `vw` follows the window, not the column, so a title in a card or beside a sidebar gets too large on a wide screen. Give it a smaller token, or make the box a size container and use `cqi` instead of `vw`.
- **A bolder weight or another typeface pushes titles off the page.** Some typefaces get much wider with weight. Measure the longest titles again at all widths, and lower the size where they no longer fit.
- **A short code or price splits inside** (`EGC` / `R`, `39,` / `90 €`). A narrow column in a card or list row was sized for the usual value, and an inherited `overflow-wrap: anywhere` breaks the longer one without any overflow to warn you. Size the column to the longest real value, set `white-space: nowrap` on codes, prices and dates, and keep `anywhere` for URLs and running text.
- **`white-space: nowrap`** on text that grows (a translation, a long name) pushes past the screen. Use it only on short, fixed labels.
- **Text in a flex or grid container falls apart.** Each inline element in it (a link, a bold word) becomes its own item, with a gap around it. Wrap the text in one element.
- **Absolutely positioned elements ignore the parent's centring**, and automatic margins do not centre a child wider than its parent. Position both on purpose (for example `inset-inline-start: 50%` plus `translate`).
- **A block element inside a paragraph** (`div`, `dialog`, `details`, a list in a `p`) ends the paragraph early, and the rest loses its style. Mount such elements outside the text.
- **Multi-column layouts for galleries** read down each column, so the order looks scrambled, and hover zooms flicker. Use a grid.
- **HTML minification can remove the space** between a word and the next inline element, so two words run together. Read the rendered text, not only the layout.

## Shared styles

- **An undefined custom property fails silently.** `var(--radius-3)` with no such token drops the whole declaration, without an error. It happens most after a component is copied from another project or a token is renamed. Run `undefined-vars.sh`.
- **A broad rule reaches parts it was not meant for.** A style for `.article a` or `.article img` also hits buttons, galleries, cards and callouts inside the article; a layout rule on `body` or a generic container hits every page type. Before you add or change such a rule, list every page type and component it matches, and look at each. Scope it to direct children or a class where you can.
- **`:not()` chains raise specificity**, so later component styles lose. Put the exclusions inside `:where()`.
- **A page that redefines a shared token** on `:root` also overrides its values at other breakpoints and themes. Set page values on the page's own container, or add a token.
- **Component styles in one page's stylesheet.** The component looks broken as soon as another page uses it. Styles live with the component, and markup and styles land in the same commit.
- **A global hover rule** (`a:hover { opacity: .7 }`) greys out every card, logo and image link. Style hover per kind of link.
- **The `background` shorthand** on a hovered or striped row also removes a background image. Set `background-color`.
- **`display: flex` or `grid` on a `dialog`** shows it while it is closed. Set the layout on `dialog[open]`.
- **A fade to transparent leaves a tinted halo** when its clear end has another hue than its solid end, often only in one theme. Derive both ends from the same colour token.

## Fixed bars and overlays

Phone browsers draw their own bars over the page. Headless browsers do not show these defects: check them on a real iPhone, or say that you could not.

- **The phone's status bar turns into a solid band.** iOS Safari looks at what is fixed to the top edge and paints its own bar in that colour. A `theme-color` tag, a background on the fixed element itself, a fixed veil and a dialog's `::backdrop` all cause it. Leave out `theme-color`, start the bar a few pixels below the edge, paint its surface on an absolutely positioned child, and make veils `position: absolute` over the whole document.
- **A menu that should cover the screen shows page content above or below it**, behind the browser's translucent bars. `inset: 0` and viewport units alone do not fix it. Hide the page regions while the menu is open, and give the page the menu's background.
- **Blurred glass turns clear.** Opacity, a transform or a transition name on the bar or a parent switches `backdrop-filter` off, and a blur that grows from zero may not come back. Put the blur on a layer of its own with constant strength, fade only that layer, and keep tint, line and shadow on a second one.
- **A bar without an edge melts into the content.** A see-through bar needs a nearly solid ground (about 90 %), a hairline and a soft shadow. Over photos, give the header a surface that guarantees contrast.
- **The bar's content jumps when the bar changes its look.** Put the pill, glass or shadow on a pseudo-element, so logo and links keep their place in both states.
- **A bar that slides away through a clipped edge** seems to vanish into an invisible line under the camera cut-out. Fade it in place, and turn off its pointer events while it is hidden.
- **No menu on a page that opens further down** (reload, back, anchor link). A bar that only returns on scroll-up stays away. Show it on arrival, and treat scrolling before the first real input as arrival, not as reading.
- **A sticky header jumps when focus moves.** The browser scrolls to the focused element and drags the bar along. Use a fixed bar plus a spacer of the same height.
- **Fixed things cover each other.** Toasts, cookie notices, buy bars and floating buttons share the bottom edge of a phone. Define one stacking and spacing order; hide floating bars while a menu or dialog is open.
- **The menu does not fit just above its breakpoint.** Measure where the links touch the logo with the real labels, and fold the menu before that width.
- **A skip link peeks into the page** when the page bounces or its outline sticks out. Clip it to one pixel until it has focus.
- **After a dialog closes, a focus ring appears around the page.** Return focus to the control that opened it, without scrolling, and give the main region no ring.
- **Closed off-canvas panels that stay rendered** cause sideways scroll, tab stops and tinted browser bars. Render them only while open.

## Motion

- **Content stays hidden when the animation script fails.** Hide content for an entrance animation only under a class that a small script in the page head sets, and remove that class after a timeout.
- **A filter on the parent of an animated element** is recomputed on every frame. Put the filter on the animated element itself.
- **Animating `border-radius`, `clip-path` or a filter on a photo** repaints it every frame and stutters on phones. Animate `opacity` and `transform` only; for a slow shape change, use `steps()`.
- **Scroll effects driven by script lag behind the finger**, which shows as jitter on phones. Use CSS scroll-driven animations where the browser supports them, with the script as a fallback. Write `animation-timeline` as a longhand property: a minifier can fold it into the `animation` shorthand, which browsers then reject.
- **A heading that types itself out letter by letter after the text around it has already appeared** looks broken. Animate the heading first and let the rest of the group wait, or reveal the whole group at once.
- **Fixed animation delays per item in the markup** (item 1 waits 0 ms, item 2 waits 100 ms ...) also delay items that appear later one at a time, for example on scroll. Compute the delays in script, only for the items that appear together, and cap them at a few steps.
- **A page-load animation that jumps.** An animation started while the page is still loading runs before the first paint, so its start is lost. Start it two animation frames after the fonts are ready, with a timeout fallback.
- **A photo that pops in halfway through its fade-in.** Wait until the image is decoded (with a time limit) before you start its animation. Never hold text back to wait for images.
- **A fade-in on the largest element in view** delays Largest Contentful Paint (a Core Web Vitals score). Show what is in view at load at once, or animate only its `transform`.
- **A zoom on a photo without a frame** looks like the picture grows. Zoom only inside a box that clips it.
- **An entrance animation and a hover effect that both set `transform`** cancel each other. Use the separate `translate` and `scale` properties for one of them.
- **A hover restarts an animation that is still running.** An element that tilts or lifts moves its edge away from the pointer, so leave and enter fire again and again and the effect stutters. Ignore new triggers while it runs, and clear that state on `animationend` and on `animationcancel`. Listen on a parent that stands still.
- **Two owners for one property.** A CSS transition and a script that writes `transform` every frame drift apart after the tab was hidden. Let one loop drive everything, and reset it when the page is hidden.
- **Two properties animated separately** (`left` and `width`, or two elements that should move as one) stutter against each other. Move one box with one `transform`.
- **An animated `box-shadow` on a gradient button** can make a phone browser drop the button's fill, so its label becomes unreadable. Animate the opacity of a pseudo-element that holds the shadow, and set a solid colour under the gradient.
- **An animation that ended still wins.** With `animation-fill-mode: both`, its last value beats later class rules, so an element never hides or fades again. Remove the animation when it has finished.
- **A custom property changed on the root for every scroll frame** restyles the whole page. Set it on the element that uses it, or animate `transform` directly.
- **Parts that each wait for their own scroll trigger.** Small pieces at the screen's bottom edge never appear on a phone. Start them with the group they belong to. Trigger each group when it is in view, not before.
- **One effect handed over to another** (a letter animation replaced by one gradient) shows a jump in colour or position. Keep the same elements and the same effect to the end.
- **A grown element is cut off by the next section**, which paints above it. Raise its section, or leave room for the largest size.
- **Several see-through layers add up to grey** while they cross. Cover the old layer completely until it is out of the way.
- **Decoration that is fine on a desktop is too strong on a phone.** Glows, spotlights and drifting shapes fill a small screen. Get the user's look at a phone early, before you polish.
- **A page transition that crossfades** shows the old and new page at the same time. Fade the old page out first, then the new one in, and keep the menu out of the transition.
- **An effect on an element disappears during a view transition**, because the browser takes a snapshot of the element without it (Safari leaves out the element's own opacity). Put the effect on a separate layer.
- **The page stays dimmed when the browser skips a transition.** If a click dims the current page as feedback, the next page must bring its own content in, also when the browser skips the transition. Test with `skipTransition()`.
- **A loading bar that jumps to full width** when a load ends just after the bar appeared. Stop it where it is and fade it out. Test with waits just over the bar's delay.
- **A duration read from CSS in script is 1000 times too small**, because a minifier writes `400ms` as `.4s`. Parse both units.
- **Prerendering the next page** runs its scripts early: analytics count visits that never happened, and animations play where nobody sees them. Prefer prefetching it, plus instant feedback on the click.
- **The page stays dimmed after a navigation that did not happen** (a file download, a stopped load). Remove the feedback when the page is shown again and after a timeout. Give links to files no such feedback.

## Page loads and scroll position

- **The page paints its top, then jumps** to the old place on reload or back (iOS Safari). Store the position, set `history.scrollRestoration = 'manual'`, restore it while the page is parsed, and show the page only when it is in place, with a time limit. Leave anchors and first visits alone.
- **Entrance animations that replay on back, or never again.** Play them once per visit. Skip them on back and when the page opens further down; the first scroll, tap or key finishes them at once.
- **Waiting for an exit animation before the navigation** feels slower than no animation. Give feedback on the click and navigate at once.
- **Hiding the page until the fonts are there** makes the header blink. First check that the flash also happens on a production build; often only the development server causes it. `document.fonts.ready` can resolve before a font was requested: load the faces you need by name.
- **A hero that stays empty until its picture arrives.** Reserve its final height, show the text at once and a placeholder for the picture. Swap pictures only when the next one is decoded.
- **A widget that loads on first use moves the page.** Even an invisible one can add a grid gap. Keep its host out of the flow until it shows something.
- **State that a late script sets** (a pressed theme switch, an open menu) flickers on load. Derive it from an attribute that is there before the first paint.

## Themes

- **Colours that only work in one theme.** White or black hairlines, strokes and shadows with raw `rgba()` vanish in the other. Every such value is a token with a value per theme; look at each change in both.
- **Rules in the text colour glare in the dark theme.** Give strong lines a role token of their own.
- **Dark surfaces need clear layers.** Several near-blacks look like one, or like a mistake. Define page, panel and raised panel, and use nothing in between.
- **Browsers darken a light-only page by themselves.** Declare `color-scheme` in CSS and in a meta tag, also when there is only one theme.
- **Blend modes flip.** `multiply` on light becomes invisible on dark; `screen` is the reverse. Set them per theme.
- **Images made for one surface** (dark logos, transparent diagrams) disappear on the other. Give them a surface of their own or a second version. A logo is never recoloured without the owner's OK.
- **`::selection`, status cards and text on tints** are easy to forget. Check them in every theme: 4.5:1 on the tint, not on the page.
- **A component that appears twice on a page** (a theme switch in the header and the menu) breaks when its script looks it up by id. Bind every instance and keep them in step.

## Controls and forms

- **A tap at a button's edge does nothing.** A press effect that shrinks the button moves its edge away from the finger. Keep an invisible hit area at full size.
- **A click gets lost in Safari** when the script replaces the button's text between press and release. Write text and states only when they really change.
- **Quick taps on next** count from the old item while the animation runs. Mark the target at once and count from the target.
- **A row of tabs that scrolls sideways looks complete.** Fade the end where more follows, add previous and next buttons, and scroll the selected tab into view, on one axis only.
- **A menu on phones that leaves out entries.** Hide nothing essential; people look there first.
- **Tooltips that leave the window** near its edges. Keep them inside, close them with Escape, and never make them the only place of a fact.
- **Arrow keys that act everywhere.** Global key handlers must ignore form fields, modifier keys and open dialogs.
- **iOS Safari zooms in when a field is tapped**, because its text is under 16 px, also through a fluid size. Use `max(1rem, 1em)`; never disable zoom.
- **A form that says "sent" while the mail failed.** Store the message first, then send it, retry, and tell someone when it still fails.
- **The only lock is in front of the app.** A private page behind an access gateway must also check the visitor itself, and stay closed when that check cannot run.

## Text, tables and data

- **Numbers 100 times too large** (cents shown as whole units), or a share that does not match its amount. Test shown values against each other, not only the calculation.
- **A label that claims more than the data.** Dates and ranges name exactly what is compared. Missing data says why it is missing.
- **Table columns that do not line up with their header.** `ch` units depend on font size and weight, so the header's columns differ from the rows'. Use one size for both, or `rem`.
- **Names squeezed to one letter per line** in a table on a phone. Give the name column a minimum width and scroll the table in its own box.
- **Hidden tab panels that keep their height** leave a hole under the short one. Size the area to the panel that shows.
- **Long lists.** Show the first ten and a "Show all 48" button.
- **Colour strength without meaning.** Colour grows with the size of a difference; tiny differences stay neutral. Sign plus colour is enough, no extra arrow.
- **A wide diagram is unreadable on a phone.** Split it into one figure per part, or give the text beside it.
- **Copy that goes stale**: counts, "new", "three years ago". Leave it out, or compute it.
- **Invented facts.** Never write a claim, award, number, role or quote that the source does not hold. Ask the owner. Legal text stays word for word.
- **Codes and singular forms leak out**: a country code in a title, "1 items". Check titles, breadcrumbs and empty lists with 0, 1 and many.

## Media

- **Crops cut the subject.** One picture is shown wide, square and rounded. Keep the subject in the central square and look at every crop. Artwork and posters are shown whole.
- **Blurry pictures.** The source was a thumbnail, or `sizes` promised less than the layout shows on a sharp screen. Start from the original and check the file the browser picked.
- **A newer format is not always smaller.** Compare the real files, and look at skies and skin for blocks.
- **Private data in photos.** Remove location and camera data from everything published, also from originals that a build copies. Apply the rotation first, or pictures fall over.
- **Arrow and symbol characters turn into emoji** on phones. Use an inline SVG icon with one size token.
- **Text in SVG files** falls back to another font on other machines. Convert it to paths.
- **An icon on a transparent ground** disappears in a dark or light browser tab. Give it a solid ground.
- **File names that differ only in capitals** work on macOS and fail on the server.

## Search, sharing and URLs

- **Previews and default hosts get indexed.** A production build served on a preview or provider hostname says nothing about `noindex`. Send it as a response header by hostname.
- **Titles repeat the brand, or miss it.** Build titles and descriptions in one place: brand once, one separator, every page type covered, empty lists `noindex`.
- **The share image stays old** after a change, because the apps cache it by address. Change the address (a version in the query).
- **Redirect chains.** Host, scheme, slash and old path should resolve in one step, for every path and not only the home page. Test old addresses with and without the closing slash.
- **Moves lose more than pages**: anchors, image and download addresses, feeds. List them before the move, and check them after it.
- **A missing file answers with the HTML error page**, which counts as a page view and confuses caches. Answer missing assets with a plain 404.
- **Analytics that silently count nothing** after an address without its closing slash, or a content security policy that misses the host. Check that a visit arrives, on the deployed site.
- **The privacy page says something else than the site does.** Change both in the same pull request.
- **Languages point only one way.** Each translation names all versions, itself included.

## Builds and deploys

- **A dependency update that was merged red.** The next deploys and all later updates fail too. Merge only when the host's own build of that pull request is green, also for bots.
- **The host uses another version of the package manager** than you do, and rejects the lockfile or ignores its settings. Pin the version in the project, and avoid settings that only one version knows.
- **A major update that builds but looks different.** Minifiers and defaults drop prefixes, fallbacks and spaces without a warning. Compare text, styles and boxes of the built pages before and after.
- **Checks that hide each other.** In a chain like `a && b && c`, one failing check keeps the rest from running, so new failures pile up unseen. A check that runs only on main comes too late. Run every check on the pull request and report all results.
- **Generated files that do not update.** The cache key must cover the generator and its settings, not only the input. Generators read no fonts or files from one person's machine.
- **A list from an API that is cut off at the first page.** Follow the cursor to the end, retry when throttled, and stop with an error when a page is missing.
- **Two people or agents push to one shared preview** and overwrite each other. Push only your own files, or use one preview each. A push must not reset settings that were made in the admin.
- **Settings typed into a dashboard disappear** with the next deploy. Keep them in the repository, or as secrets.

## Checking

- **Computed styles can be right while the page looks wrong** (selector specificity, CSS order after bundling, wrapper elements). Take screenshots.
- **A browser tab or pane that is not visible runs no animation frames**, so animations seem stuck. Check long pages with fresh loads and instant scrolling, or use a headless browser such as Playwright.
- **Headless screenshots from a container never finish** when the page's Content Security Policy forces `https` and the dev server only speaks `http`. Turn off the CSP in the test browser (Playwright: `bypassCSP`).
- **The content editor must show what the page shows.** If users edit content in a CMS or admin tool, every block previews as it looks on the page, and every entry opens. Open the changed entries after a change to the content schema.
- **Link previews in messengers and social media** cut long titles from the right, so put the brand first. Give the share image an absolute URL, width, height and alt text. Preview and staging builds must not name the production URL as canonical, and should be marked `noindex`.

## When a fix does not hold

Most long fix chains (the same header, glow or alignment fixed four times) patched the symptom each time.

- **After the second failed fix, stop.** Undo the attempts. Say in one sentence what the browser does and why, and prove it with a small test page, a recording or the browser's source. Then fix that.
- **Look for the cause before you compensate.** A shifted image, an odd gap or a wrong size often comes from one broad rule somewhere else. Remove it instead of adding a counter-rule.
- **Prefer removing.** An effect that needs a third workaround usually should go. Offer that to the user.
- **Reproduce it where it was seen**: the same device, a production build, the same way in (reload, back, a link from another page).
- **Turn it into a check** when the defect can be measured. Otherwise add it to this kind of list, with symptom and fix.
