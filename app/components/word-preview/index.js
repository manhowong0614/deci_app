Component({
  properties: {words: {type: Array, value: []}, title: String, label: String, variant: String},
  data: {open: false, meanings: true},
  pageLifetimes: {hide() { this.close() }},
  methods: {
    show() { this.triggerEvent('open'); this.setData({open: true, meanings: true}) },
    close() { this.setData({open: false}) },
    detail(e) { this.triggerEvent('worddetail', {id: e.currentTarget.dataset.id}) },
    flip() { this.setData({meanings: !this.data.meanings}) },
    blockScroll() {}
  }
})
