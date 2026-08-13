// ...existing code...
// 图片点击放大功能，适用于所有博客正文图片

// 图片点击弹窗+放大缩小功能，适用于所有正文图片
document.addEventListener('DOMContentLoaded', function() {
  document.querySelectorAll('article img, .blog-content img, img').forEach(function(img) {
    if (img.classList.contains('no-popup')) return;
    img.style.cursor = 'zoom-in';
    img.addEventListener('click', function(e) {
      if (img.closest('.img-popup-mask')) return;
      var mask = document.createElement('div');
      mask.className = 'img-popup-mask';
      mask.style.position = 'fixed';
      mask.style.left = 0;
      mask.style.top = 0;
      mask.style.right = 0;
      mask.style.bottom = 0;
      mask.style.background = 'rgba(0,0,0,0.8)';
      mask.style.display = 'flex';
      mask.style.alignItems = 'center';
      mask.style.justifyContent = 'center';
      mask.style.zIndex = 9999;

      var box = document.createElement('div');
      box.style.position = 'relative';

      var big = document.createElement('img');
      big.src = img.src;
      big.style.maxWidth = '95vw';
      big.style.maxHeight = '80vh';
      big.style.boxShadow = '0 0 20px rgba(0,0,0,0.5)';
      big.style.cursor = 'grab';
      big.style.transition = 'transform 0.2s';
      big.style.transform = 'scale(1)';

      let scale = 1;
      function setScale(s) {
        scale = Math.max(0.2, Math.min(s, 5));
        big.style.transform = 'scale(' + scale + ')';
      }

      // 鼠标滚轮缩放
      big.addEventListener('wheel', function(ev) {
        ev.preventDefault();
        setScale(scale + (ev.deltaY < 0 ? 0.1 : -0.1));
      });

      // 按钮缩放
      var btns = document.createElement('div');
      btns.style.position = 'absolute';
      btns.style.top = '10px';
      btns.style.right = '10px';
      btns.style.zIndex = 2;
      btns.innerHTML = '<button style="margin-right:5px;" title="放大">＋</button>' +
        '<button style="margin-right:5px;" title="缩小">－</button>' +
        '<button title="关闭">✕</button>';
      var plusBtn = btns.children[0];
      var minusBtn = btns.children[1];
      var closeBtn = btns.children[2];
      plusBtn.onclick = function(ev){ ev.stopPropagation(); setScale(scale+0.2); };
      minusBtn.onclick = function(ev){ ev.stopPropagation(); setScale(scale-0.2); };
      closeBtn.onclick = function(ev){ ev.stopPropagation(); document.body.removeChild(mask); };

      box.appendChild(big);
      box.appendChild(btns);
      mask.appendChild(box);
      mask.addEventListener('click', function(e) {
        if (e.target === mask) document.body.removeChild(mask);
      });
      document.body.appendChild(mask);
      setScale(1);
    });
  });
});

// 主功能：折叠标题 + 三级大纲（H2->一级, H3->二级, H4->三级），并为缺失 id 的标题生成锚点
document.addEventListener('DOMContentLoaded', function() {

  function slugify(text) {
    return (text || '').toString().trim().toLowerCase()
      .replace(/[^\w\s\-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/\-+/g, '-');
  }

  function ensureId(el, prefix) {
    if (el.id) return el.id;
    var base = (prefix ? (prefix + '-' + slugify(el.textContent || el.innerText || 'heading')) : slugify(el.textContent || el.innerText || 'heading')) || 'heading';
    var id = base, i = 1;
    while (document.getElementById(id)) {
      id = base + '-' + (i++);
    }
    el.id = id;
    return id;
  }

  // 返回 header 之后，直到遇到相同或更高级别标题为止的所有连续元素
  function getFoldContent(header) {
    var content = [];
    var el = header.nextElementSibling;
    var hdrLevel = /^H([1-6])$/i.test(header.tagName) ? parseInt(header.tagName.charAt(1), 10) : 0;
    while (el) {
      // 如果遇到新的标题，且层级不高于当前标题，则停止收集
      if (el.tagName && /^H[1-6]$/i.test(el.tagName)) {
        var curLevel = parseInt(el.tagName.charAt(1), 10);
        if (curLevel <= hdrLevel) break;
      }
      // 防止把页面布局元素（侧栏、浮动大纲、评论容器等）纳入折叠范围
      var tag = (el.tagName || '').toUpperCase();
      if (tag === 'NAV' || tag === 'ASIDE' || el.classList && (el.classList.contains('blog-nav') || el.classList.contains('outline') || el.classList.contains('floating-outline') || el.id === 'giscus-comments')) {
        break;
      }
      content.push(el);
      el = el.nextElementSibling;
    }
    return content;
  }

  // 为 H2/H3/H4 添加折叠交互（点击折叠其下所有内容直到下一个相同或更高级标题）
  var headings = document.querySelectorAll('article h2, article h3, article h4, .post-content h2, .post-content h3, .post-content h4, .blog-content h2, .blog-content h3, .blog-content h4');
  headings.forEach(function(h) {
    var content = getFoldContent(h);
      if (content.length) {
      h.classList.add('fold-title');
      // 过滤掉任何布局元素，避免干扰侧栏/大纲等
      var filtered = content.filter(function(e){
        if (!e) return false;
        var t = (e.tagName||'').toUpperCase();
        if (t === 'NAV' || t === 'ASIDE') return false;
        if (e.classList && (e.classList.contains('blog-nav') || e.classList.contains('outline') || e.classList.contains('floating-outline') || e.id === 'giscus-comments')) return false;
        return true;
      });
      filtered.forEach(function(e){ e.classList.add('fold-content'); });
      // 清理可能误加在布局上的 fold-content
      content.forEach(function(e){ if (e && e.classList && (e.classList.contains('blog-nav') || e.classList.contains('outline') || e.classList.contains('floating-outline'))) { e.classList.remove('fold-content'); } });
      h.style.cursor = 'pointer';
      h.addEventListener('click', function() {
        var collapsed = !h.classList.contains('fold-collapsed');
        // 仅对过滤后的内容切换折叠状态
        filtered.forEach(function(e){ e.classList.toggle('fold-collapsed', collapsed); });
        h.classList.toggle('fold-collapsed', collapsed);
      });
    }
  });

  // 大纲构建（支持三级：H2,H3,H4）
  var outline = document.getElementById('outline-list');
  if (outline) {
    // 定位文章主体
    var contentRoot = document.querySelector('.post-content') || document.querySelector('article') || document.querySelector('.blog-content') || document.querySelector('main') || document.body;
    var hs = contentRoot.querySelectorAll('h2, h3, h4');
    if (hs.length) {
      outline.innerHTML = '';
      var parents = [outline]; // parents[0] 对应 H2 的 ul，parents[1] H3，parents[2] H4

      hs.forEach(function(h) {
        var level = /^H([1-6])$/i.test(h.tagName) ? parseInt(h.tagName.charAt(1), 10) : 0;
        if (level < 2 || level > 4) return;
        var idx = level - 2; // H2->0, H3->1, H4->2

        ensureId(h, 'outline');

        // 如果需要更深的层级，确保 parents 有对应的 ul（将上一个 li 作为父节点）
        while (parents.length <= idx) {
          var lastParent = parents[parents.length - 1];
          var lastLi = lastParent.lastElementChild;
          if (!lastLi) {
            lastLi = document.createElement('li');
            lastParent.appendChild(lastLi);
          }
          var newUl = document.createElement('ul');
          lastLi.appendChild(newUl);
          parents.push(newUl);
        }

        // 收缩到当前层级
        parents = parents.slice(0, idx + 1);

        var li = document.createElement('li');
        var a = document.createElement('a');
        a.href = '#' + h.id;
        a.textContent = (h.textContent || h.innerText || '').trim();
        a.addEventListener('click', function(e) {
          e.preventDefault();
          var target = document.getElementById(h.id);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            try { history.replaceState(null, null, '#' + h.id); } catch (e) {}
          }
        });
        li.appendChild(a);
        parents[parents.length - 1].appendChild(li);
      });

      // 简单样式（建议迁移到 assets/blog.css）
      outline.style.listStyle = 'none';
      outline.querySelectorAll('ul').forEach(function(u){ u.style.margin = '0 0 0 1em'; u.style.paddingLeft = '0.6em'; });
      outline.querySelectorAll('li').forEach(function(li){ li.style.margin = '0.15em 0'; });
      outline.querySelectorAll('a').forEach(function(a){ a.style.textDecoration = 'none'; a.style.color = 'inherit'; cursorPointer(a); });

      function cursorPointer(el){ el.style.cursor = 'pointer'; }
    }
  }

}); // DOMContentLoaded end

// ...existing code...

function toggleBlogNav() {
  const nav = document.querySelector('.blog-nav');
  if (!nav) return;
  const body = document.body;

  // 在桌面上用 .collapsed；在小屏用 body.blog-nav-open 来打开
  if (window.matchMedia && window.matchMedia('(max-width:900px)').matches) {
    body.classList.toggle('blog-nav-open');
    if (body.classList.contains('blog-nav-open')) {
      localStorage.setItem('blogNavOpen', '1');
    } else {
      localStorage.removeItem('blogNavOpen');
    }
  } else {
    nav.classList.toggle('collapsed');
    body.classList.toggle('blog-nav-collapsed', nav.classList.contains('collapsed'));
    if (nav.classList.contains('collapsed')) {
      localStorage.setItem('blogNavCollapsed', '1');
    } else {
      localStorage.removeItem('blogNavCollapsed');
    }
  }
}

// 注：固定切换按钮已移除，保留原有侧栏切换逻辑（`toggleBlogNav()`）以供页面控件使用


// 浮动大纲：把页面内 .outline 转为右侧可收起/展开的浮动菜单（会克隆原 ul，保留原位置以防兼容问题）
document.addEventListener('DOMContentLoaded', function() {
  var originalOutline = document.querySelector('.outline');
  if (!originalOutline) return;

  // 查找内部的 ul#outline-list 或第一个 ul
  var srcUl = originalOutline.querySelector('#outline-list') || originalOutline.querySelector('ul');
  if (!srcUl) return;

  // 创建浮动容器
  var floatWrap = document.createElement('aside');
  floatWrap.className = 'floating-outline';
  floatWrap.setAttribute('aria-hidden', 'false');

  var header = document.createElement('div');
  header.className = 'floating-outline-header';

  var title = document.createElement('strong');
  title.className = 'floating-outline-title';
  title.textContent = '大纲';
  header.appendChild(title);

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'floating-outline-toggle';
  btn.title = '收起大纲';
  btn.innerHTML = '▾';
  header.appendChild(btn);

  // 可选：收起到小标签时也能打开
  var tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'floating-outline-tab';
  tab.title = '打开大纲';
  tab.innerHTML = '大纲';
  tab.style.display = 'none';

  var body = document.createElement('div');
  body.className = 'floating-outline-body';

  // 克隆原 ul，避免移动 DOM 导致页面布局变更
  var cloned = srcUl.cloneNode(true);
  // 给克隆的链接加上平滑滚动处理
        cloned.querySelectorAll('a').forEach(function(a) {
    a.addEventListener('click', function(e) {
      var href = a.getAttribute('href') || '';
      if (href.charAt(0) === '#') {
        e.preventDefault();
        var id = href.slice(1);
        var target = document.getElementById(id);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          try { history.replaceState(null, null, '#' + id); } catch (err) {}
        }

        // 仅在小屏或侧栏处于 overlay 打开的情况下收起左侧导航，避免在桌面强制隐藏侧栏
        var blogNav = document.querySelector('.blog-nav');
        var isSmall = window.matchMedia && window.matchMedia('(max-width:900px)').matches;
        if ((isSmall || document.body.classList.contains('blog-nav-open')) && blogNav && !blogNav.classList.contains('collapsed')) {
          blogNav.classList.add('collapsed');
          document.body.classList.add('blog-nav-collapsed');
          localStorage.setItem('blogNavCollapsed', '1');
          if (document.body.classList.contains('blog-nav-open')) {
            document.body.classList.remove('blog-nav-open');
            localStorage.removeItem('blogNavOpen');
          }
        }

        // 小屏幕上点击后自动收起浮动大纲
        if (window.matchMedia && window.matchMedia('(max-width:900px)').matches) {
          floatWrap.classList.add('collapsed');
          localStorage.setItem('outlineCollapsed', '1');
        }
      }
    });
  });

  body.appendChild(cloned);
  floatWrap.appendChild(header);
  floatWrap.appendChild(body);
  document.body.appendChild(floatWrap);
  document.body.appendChild(tab);

  // 隐藏原始位置的大纲（保留在 DOM 中以便 SEO/无 JS 用户）
  originalOutline.style.visibility = 'hidden';
  originalOutline.style.height = '0';
  originalOutline.style.overflow = 'hidden';

  // 读取上次状态
  var collapsed = localStorage.getItem('outlineCollapsed') === '1';
  if (collapsed) {
    floatWrap.classList.add('collapsed');
    tab.style.display = 'block';
  }

  function updateToggleUI() {
    var isCollapsed = floatWrap.classList.contains('collapsed');
    btn.title = isCollapsed ? '展开大纲' : '收起大纲';
    btn.innerHTML = isCollapsed ? '▸' : '▾';
    tab.style.display = isCollapsed ? 'block' : 'none';
  }
  updateToggleUI();

  btn.addEventListener('click', function(e) {
    e.stopPropagation();
    var isCollapsed = floatWrap.classList.toggle('collapsed');
    localStorage.setItem('outlineCollapsed', isCollapsed ? '1' : '0');
    updateToggleUI();
  });

  tab.addEventListener('click', function(e) {
    e.stopPropagation();
    floatWrap.classList.remove('collapsed');
    localStorage.setItem('outlineCollapsed', '0');
    updateToggleUI();
  });

  // 点击浮动外部时，根据需要自动收起（可选行为，注释掉可禁用）
  document.addEventListener('click', function(e) {
    if (!floatWrap.contains(e.target) && !e.target.classList.contains('floating-outline-toggle') && window.matchMedia && window.matchMedia('(max-width:900px)').matches) {
      // 小屏自动收起
      floatWrap.classList.add('collapsed');
      localStorage.setItem('outlineCollapsed', '1');
      updateToggleUI();
    }
  });

  // 响应窗口大小：在窄屏时默认收起，宽屏时恢复上次状态
  function handleResize() {
    if (window.matchMedia && window.matchMedia('(max-width:900px)').matches) {
      // 小屏收起
      if (!floatWrap.classList.contains('collapsed')) {
        floatWrap.classList.add('collapsed');
      }
    } else {
      // 桌面恢复上次存储状态
      var persisted = localStorage.getItem('outlineCollapsed') === '1';
      if (persisted) floatWrap.classList.add('collapsed'); else floatWrap.classList.remove('collapsed');
    }
    updateToggleUI();
  }
  window.addEventListener('resize', handleResize);
  handleResize();
});

function insertGiscusComment(containerId) {
    var container = document.getElementById(containerId);
    if (!container) {
        // 如果没有指定容器，则自动在 body 最后插入
        container = document.createElement('div');
        container.id = 'giscus-comments';
        document.body.appendChild(container);
    }
    var script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    script.setAttribute('data-repo', 'liangrui198/liangrui198.github.io');
    script.setAttribute('data-repo-id', 'R_kgDOPMLglw');
    script.setAttribute('data-category', 'Show and tell');
    script.setAttribute('data-category-id', 'DIC_kwDOPMLgl84CtH7_');
    script.setAttribute('data-mapping', 'pathname');
    script.setAttribute('data-strict', '0');
    script.setAttribute('data-reactions-enabled', '1');
    script.setAttribute('data-emit-metadata', '0');
    script.setAttribute('data-input-position', 'bottom');
    script.setAttribute('data-theme', 'preferred_color_scheme');
    script.setAttribute('data-lang', 'zh-CN');
    script.setAttribute('crossorigin', 'anonymous');
    script.async = true;
    container.appendChild(script);
}

// 保证当前激活菜单在页面加载时可见（全局回退，防止某些页面状态未恢复）
document.addEventListener('DOMContentLoaded', function() {
  try {
    var activeLink = document.querySelector('.blog-nav-link.active');
    if (activeLink) {
      var parent = activeLink.parentNode;
      while (parent && parent.classList) {
        var submenu = parent.querySelector('.submenu');
        var btn = parent.querySelector('.toggle-btn');
        if (submenu && btn) {
          submenu.classList.remove('collapsed');
          btn.classList.add('open');
        }
        parent = parent.parentNode.closest && parent.parentNode.closest('.blog-nav-item');
      }

      // 如果侧栏被折叠，恢复显示（以便当前页面能看到菜单）
      var blogNav = document.querySelector('.blog-nav');
      if (blogNav && blogNav.classList.contains('collapsed')) {
        blogNav.classList.remove('collapsed');
        document.body.classList.remove('blog-nav-collapsed');
        try { localStorage.removeItem('blogNavCollapsed'); } catch(e){}
      }
    }
  } catch (e) {
    // 安全容错：不影响其他功能
    console.warn('restore active menu failed', e);
  }
});