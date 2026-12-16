// Draws a model from model.js on a canvas with WebGL 2. It only touches the canvas it is given.
//
// Colours work as in salad.js: the light picks a colour between lit, base and shaded. Shadows and the gaps
// between the pieces only move that choice towards shaded, so the salad keeps the palette of the drawings.

// The part of the picture that the canvas covers, in the units of the drawings. It is larger than a drawing, so
// that the pieces fall in from above. The size of .hero-salad canvas in styles.css must match.
const FRAME = { left: -44, top: -100, width: 528, height: 480 };

const FALL_HEIGHT = 420;
const SHADOW_MAP_SIZE = 2048;
const SHADOW_REACH = 235;
const MAX_PIXEL_RATIO = 2;
const TABLE_SHADOW_OPACITY = 0.18;

// basis, position, colours and delay of one instance, as [attribute location, number of floats].
const INSTANCE_LAYOUT = [[2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [9, 1]];
const INSTANCE_FLOATS = INSTANCE_LAYOUT.reduce((sum, [, size]) => sum + size, 0);

const VERTEX_SHADER = `#version 300 es
layout(location = 0) in vec3 a_point;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in mat3 a_basis;
layout(location = 5) in vec3 a_position;
layout(location = 6) in vec3 a_lit;
layout(location = 7) in vec3 a_base;
layout(location = 8) in vec3 a_shaded;
layout(location = 9) in float a_delay;

uniform mat4 u_projection;
uniform float u_yaw;
uniform float u_time;

out vec3 v_modelPoint;
out vec3 v_point;
out vec3 v_normal;
flat out vec3 v_lit;
flat out vec3 v_base;
flat out vec3 v_shaded;

vec3 turn(vec3 p) {
    return vec3(p.x * cos(u_yaw) - p.y * sin(u_yaw), p.x * sin(u_yaw) + p.y * cos(u_yaw), p.z);
}

void main() {
    // a piece appears small, high above the basin, and falls faster and faster.
    float fall = clamp((u_time - a_delay) / ${FALL_SECONDS.toFixed(2)}, 0.0, 1.0);
    v_modelPoint = a_position + a_basis * a_point * smoothstep(0.0, 0.25, fall);
    v_point = turn(v_modelPoint) + vec3(0.0, 0.0, ${FALL_HEIGHT.toFixed(1)} * (1.0 - fall * fall));

    vec3 squaredLengths = vec3(dot(a_basis[0], a_basis[0]), dot(a_basis[1], a_basis[1]), dot(a_basis[2], a_basis[2]));
    v_normal = turn(a_basis * (a_normal / squaredLengths));
    v_lit = a_lit;
    v_base = a_base;
    v_shaded = a_shaded;
    gl_Position = u_projection * vec4(v_point, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp sampler2DShadow;

in vec3 v_modelPoint;
in vec3 v_point;
in vec3 v_normal;
flat in vec3 v_lit;
flat in vec3 v_base;
flat in vec3 v_shaded;

uniform mat4 u_lightProjection;
uniform sampler2DShadow u_shadowMap;
uniform vec3 u_light;
uniform vec3 u_toCamera;
uniform vec2 u_mound; // radius and height
uniform float u_shine;
uniform float u_opacity;
uniform bool u_isInSalad;

out vec4 color;

// 0 in the shadow, 1 in the light. The average of nine places, so the edge is soft.
float getSunlight(vec3 normal) {
    vec3 place = (u_lightProjection * vec4(v_point + normal * 1.2, 1.0)).xyz * 0.5 + 0.5;
    float sum = 0.0;
    for (int x = -1; x <= 1; x++)
        for (int y = -1; y <= 1; y++)
            sum += texture(u_shadowMap, vec3(place.xy + vec2(x, y) * 1.4 / ${SHADOW_MAP_SIZE.toFixed(1)}, place.z - 0.0012));
    return sum / 9.0;
}

void main() {
    vec3 normal = normalize(gl_FrontFacing ? v_normal : -v_normal);
    float facing = dot(normal, u_light);
    float sunlight = facing > 0.0 ? getSunlight(normal) : 0.0;
    float level = (max(facing, 0.0) * sunlight + min(facing, 0.0) + 0.3) / 1.2 + (1.0 - sunlight) * 0.1 * normal.z;

    // the deeper between the pieces, the darker.
    float openness = 1.0;
    if (u_isInSalad) {
        float distance = length(v_modelPoint.xy) / u_mound.x;
        float surface = u_mound.y * (1.0 - distance * distance);
        openness = smoothstep(-17.0, 3.0, v_modelPoint.z - surface);
        level -= (1.0 - openness) * 0.3;
    }
    level = clamp(level, 0.0, 1.0);

    vec3 paint = level < 0.5 ? mix(v_shaded, v_base, level * 2.0) : mix(v_base, v_lit, level * 2.0 - 1.0);
    paint *= mix(0.8, 1.0, openness);

    float highlight = pow(max(dot(normal, normalize(u_light + u_toCamera)), 0.0), 70.0);
    paint = mix(paint, vec3(1.0), highlight * u_shine * sunlight);
    color = vec4(paint * u_opacity, u_opacity);
}`;

const DEPTH_ONLY_SHADER = `#version 300 es
precision highp float;
void main() {}`;

// Throws when the browser can't do it. The page then shows the drawing.
function createRenderer(canvas, model) {
    const gl = canvas.getContext('webgl2', { antialias: true });
    if (!gl)
        throw new Error('WebGL 2 is not available');

    const paintProgram = createProgram(gl, FRAGMENT_SHADER);
    const depthProgram = createProgram(gl, DEPTH_ONLY_SHADER);
    const parts = model.parts.map(part => uploadPart(gl, part));
    const tableShadow = uploadPart(gl, { ...model.shadow, shine: 0 });
    const shadowMap = createShadowMap(gl);
    const lightProjection = getLightProjection();
    const { radius } = VESSELS.basin;

    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const drawPart = part => {
        gl.bindVertexArray(part.vertexArray);
        gl.drawElementsInstanced(gl.TRIANGLES, part.indexCount, gl.UNSIGNED_SHORT, 0, part.instanceCount);
    };

    const drawShadowMap = (yaw, time) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowMap.framebuffer);
        gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(depthProgram.program);
        gl.uniformMatrix4fv(depthProgram.uniforms.u_projection, false, lightProjection);
        gl.uniform1f(depthProgram.uniforms.u_yaw, yaw);
        gl.uniform1f(depthProgram.uniforms.u_time, time);
        parts.forEach(drawPart);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    const drawPicture = (yaw, tilt, time) => {
        const { program, uniforms } = paintProgram;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindTexture(gl.TEXTURE_2D, shadowMap.texture);
        gl.uniformMatrix4fv(uniforms.u_projection, false, getCameraProjection(tilt));
        gl.uniformMatrix4fv(uniforms.u_lightProjection, false, lightProjection);
        gl.uniform3fv(uniforms.u_light, normalize(LIGHT));
        gl.uniform3f(uniforms.u_toCamera, 0, -Math.cos(tilt), Math.sin(tilt));
        gl.uniform2f(uniforms.u_mound, radius, radius * MOUND_RATIO);
        gl.uniform1f(uniforms.u_time, time);

        // the shadow on the table is see-through and doesn't turn.
        gl.enable(gl.BLEND);
        gl.uniform1f(uniforms.u_yaw, 0);
        gl.uniform1f(uniforms.u_opacity, TABLE_SHADOW_OPACITY);
        gl.uniform1f(uniforms.u_shine, 0);
        gl.uniform1i(uniforms.u_isInSalad, 0);
        drawPart(tableShadow);
        gl.disable(gl.BLEND);

        gl.uniform1f(uniforms.u_yaw, yaw);
        gl.uniform1f(uniforms.u_opacity, 1);
        for (const part of parts) {
            gl.uniform1f(uniforms.u_shine, part.shine);
            gl.uniform1i(uniforms.u_isInSalad, part.isInSalad ? 1 : 0);
            drawPart(part);
        }
    };

    return {
        // time: seconds since the pieces started to fall.
        draw({ yaw, tilt }, time) {
            fitToScreen(canvas);
            drawShadowMap(yaw, time);
            drawPicture(yaw, tilt, time);
        }
    };
}

function fitToScreen(canvas) {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    // setting the size clears the canvas, even when the size is the same.
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
    }
}

/* ---------- projections, as matrices stored column by column ---------- */

// The camera of salad.js, with a tilt that can change.
function getCameraProjection(tilt) {
    const rimY = getStandingRimY(VESSELS.basin, tilt);
    const right = 2 / FRAME.width;
    const up = 2 / FRAME.height;
    const near = 1 / 1000;
    return [
        right, 0, 0, 0,
        0, Math.sin(tilt) * up, Math.cos(tilt) * near, 0,
        0, Math.cos(tilt) * up, -Math.sin(tilt) * near, 0,
        (CENTER_X - FRAME.left) * right - 1, 1 - (rimY - FRAME.top) * up, 0, 1
    ];
}

// The salad as the light sees it.
function getLightProjection() {
    const light = normalize(LIGHT);
    const right = normalize(cross([0, 0, 1], light));
    const up = cross(light, right);
    const rows = [scale(right, 1 / SHADOW_REACH), scale(up, 1 / SHADOW_REACH), scale(light, -1 / 600)];
    return [0, 1, 2].flatMap(axis => [...rows.map(row => row[axis]), 0]).concat([0, 0, 0, 1]);
}

/* ---------- WebGL objects ---------- */

function createProgram(gl, fragmentSource) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, fragmentSource]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
            throw new Error(`Shader: ${gl.getShaderInfoLog(shader)}`);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(`Shader program: ${gl.getProgramInfoLog(program)}`);

    const uniforms = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(program, i);
        uniforms[name] = gl.getUniformLocation(program, name);
    }
    return { program, uniforms };
}

function uploadPart(gl, { mesh, instances, shine, isInSalad }) {
    const vertexArray = gl.createVertexArray();
    gl.bindVertexArray(vertexArray);

    const uploadFloats = values => {
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
    };
    [mesh.positions, mesh.normals].forEach((values, location) => {
        uploadFloats(values);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
    });

    uploadFloats(instances.flatMap(({ basis, position, colors, delay }) =>
        [...basis.flat(), ...position, ...colors.flatMap(toChannels), delay]));
    let offset = 0;
    for (const [location, size] of INSTANCE_LAYOUT) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, INSTANCE_FLOATS * 4, offset * 4);
        gl.vertexAttribDivisor(location, 1);
        offset += size;
    }

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW);
    return { vertexArray, indexCount: mesh.indices.length, instanceCount: instances.length, shine, isInSalad };
}

function createShadowMap(gl) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);

    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { framebuffer, texture };
}

function toChannels(hex) {
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}
