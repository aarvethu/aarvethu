@flow:PUB-PAGE-LEARNING @role:public @ui-verified
Feature: Read the Learning page
  As a visitor I want to browse learning programmes from approved providers so that I can pick a course beyond my syllabus.

  Background:
    Given I am signed out and I open the "Learning" page

  Scenario: Visitor sees learning programmes
    When the page loads
    Then I see "Learning partners" and the heading "Courses that go beyond the syllabus."
    And I see programmes listed under their category and mode

  Scenario: Visitor filters programmes
    When I type in "Search learning programmes"
    And I choose a "Category" such as "Technology" and a "Mode" such as "Online"
    Then only matching programmes remain
    And choosing "Clear filters" shows every programme again
    And when nothing matches I see "No programmes match these filters."

  Scenario: Visitor moves on to partner or membership pages
    When I choose "Become a learning partner"
    Then the partner page opens
    And when I choose the membership link the membership page opens
