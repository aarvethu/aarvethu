@flow:PUB-PAGE-CONTACT @role:public @ui-verified
Feature: Read the Contact page
  As a visitor I want to find the right support or grievance contact so that I can reach the right team.

  Background:
    Given I am signed out and I open the "Contact" page

  Scenario: Visitor sees contact options
    When the page loads
    Then I see the heading "Real people, real answers —"
    And I see "Pick the door that fits your question."
    And I see the "Everyday help" card with "Support", "Phone", "Email" and "Refunds & cancellation"
    And I see the "Formal complaint" card with the Grievance Officer, "Registered office" and "Operator"
    And I see "What we commit to is versioned and dated." with links to the policy pages

  Scenario: Visitor follows a policy link
    When I choose "Service levels & timelines"
    Then the "Service Levels & Timelines" page opens
    And when I choose "Privacy Notice" the Privacy page opens

  Scenario: Signed-in visitor sees the same contact details
    Given I am signed in as a college partner
    When I open the "Contact" page
    Then I see the same contact cards and policy links
