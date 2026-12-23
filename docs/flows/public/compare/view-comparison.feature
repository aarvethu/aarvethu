@flow:PUB-COMPARE-VIEW @role:public @ui-verified
Feature: View the side-by-side comparison
  As a student I want to compare my chosen colleges side by side so that I can pick the best fit.

  Background:
    Given I am signed in as a student and I have at least one college in my comparison
    And I open the "Compare" page

  Scenario: Student sees the comparison
    When the page loads
    Then I see the "Back to search" link and the comparison title
    And I see one column per compared college with its photo, name and badges
    And I see the parameter rows with each college's values
    And I see "Add another college" when there is room for more
    And I see "Download Report" when at least two colleges are compared

  Scenario: Comparison cannot load
    Given my comparison cannot be loaded
    When the page loads
    Then I see "Couldn't load your comparison."

  Scenario: Signed-out visitor is asked to sign in
    Given I am signed out
    When I open the "Compare" page
    Then I am asked to sign in as a student to see my comparison
