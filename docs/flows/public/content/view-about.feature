@flow:PUB-PAGE-ABOUT @role:public @ui-verified
Feature: Read the About page
  As a visitor I want to understand what AARVETHU is and who it serves so that I can trust it with my college search.

  Background:
    Given I am signed out and I open the "About" page

  Scenario: Visitor reads the About page
    When the page loads
    Then I see the heading "AARVETHU. Admissions, connected."
    And I see feature cards such as "College discovery", "Side-by-side comparison", "Guided application", "Status tracking" and "Assistant support"
    And I see closing actions to search colleges and read "How It Works"
    And I see the call to action "Find your next college."

  Scenario: Visitor follows the actions from the About page
    When I choose the search action
    Then the college search page opens
    And the About page itself is public and needs no account

  Scenario: Signed-in visitor sees the same page
    Given I am signed in as a student
    When I open the "About" page
    Then I see the same page and the same actions
