@flow:PUB-PAGE-CAREERS @role:public @ui-verified
Feature: Read the Careers page
  As a visitor I want to see work opportunities for students so that I can find an internship, job or apprenticeship.

  Background:
    Given I am signed out and I open the "Careers" page

  Scenario: Visitor sees career opportunities
    When the page loads
    Then I see "Career partners" and the heading "Work experience before you graduate."
    And I see the line "Internships, apprenticeships and entry-level roles. No fee to apply."
    And I see the "Career partners" logo rail
    And I see opportunities listed with their type and mode

  Scenario: Visitor filters opportunities
    When I search in "Search role, company or skill"
    And I choose a type such as "Internship" and a mode such as "Remote"
    Then only matching roles remain
    And choosing "Clear filters" shows every role again
    And when nothing matches I see "No roles match these filters."

  Scenario: Partner follows the partner call to action
    When I choose "Become a career partner"
    Then the partner page opens
    And I see "Hiring with AARVETHU" explaining that partners pay to post and students never pay to apply
